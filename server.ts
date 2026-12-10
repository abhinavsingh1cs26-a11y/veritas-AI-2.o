import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express, { type Request, type Response } from "express";
import { GoogleGenAI, Type, type GenerateContentResponse, type Part, type Schema } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const MODEL_NAME = "gemini-4-hydrogen";

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 50 * 1024 * 1024;

function hasConfiguredEnv(value: string | undefined, placeholder: string): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim() !== placeholder;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!hasConfiguredEnv(apiKey, "MY_GEMINI_API_KEY")) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your Gemini API key in the Settings > Secrets panel."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface SightengineDetection {
  is_ai_generated: boolean;
  deepfake_score: number;
  genai_score: number;
  provider: string;
  details: string;
}

async function runSightengineImageCheck(
  base64: string,
  mimeType: string,
  filename: string
): Promise<SightengineDetection | null> {
  const apiUser = process.env.SIGHTENGINE_API_USER;
  const apiSecret = process.env.SIGHTENGINE_API_SECRET;
  if (
    !hasConfiguredEnv(apiUser, "MY_SIGHTENGINE_API_USER") ||
    !hasConfiguredEnv(apiSecret, "MY_SIGHTENGINE_API_SECRET")
  ) {
    return null;
  }

  try {
    const buffer = Buffer.from(base64, "base64");
    const blob = new Blob([buffer], { type: mimeType });
    const formData = new FormData();
    formData.append("media", blob, filename || "image.jpg");
    formData.append("models", "deepfake,genai");
    formData.append("api_user", apiUser.trim());
    formData.append("api_secret", apiSecret.trim());

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    const response = await fetch("https://api.sightengine.com/1.0/check.json", {
      method: "POST",
      body: formData,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      status?: string;
      type?: { deepfake?: number; ai_generated?: number };
    };
    if (data.status !== "success" || !data.type) {
      return null;
    }

    const deepfakeScore = Math.min(1, Math.max(0, Number(data.type.deepfake ?? 0)));
    const genaiScore = Math.min(1, Math.max(0, Number(data.type.ai_generated ?? 0)));
    const isAiGenerated = Math.max(deepfakeScore, genaiScore) >= 0.75;

    return {
      is_ai_generated: isAiGenerated,
      deepfake_score: deepfakeScore,
      genai_score: genaiScore,
      provider: "Sightengine (deepfake + genai)",
      details: isAiGenerated
        ? `Sightengine detected high synthetic media probability (deepfake ${(deepfakeScore * 100).toFixed(1)}%, AI-generated ${(genaiScore * 100).toFixed(1)}%).`
        : `Sightengine visual check completed (deepfake ${(deepfakeScore * 100).toFixed(1)}%, AI-generated ${(genaiScore * 100).toFixed(1)}%).`,
    };
  } catch {
    return null;
  }
}

interface FactCheckReviewItem {
  claimText: string;
  publisherName: string;
  url: string;
  title: string;
  reviewDate: string | null;
  textualRating: string;
}

async function runGoogleFactCheckSearch(query: string): Promise<FactCheckReviewItem[]> {
  const apiKey = process.env.GOOGLE_FACT_CHECK_API_KEY;
  if (!hasConfiguredEnv(apiKey, "MY_GOOGLE_FACT_CHECK_API_KEY")) {
    return [];
  }

  const trimmed = query.trim().slice(0, 200);
  if (!trimmed) return [];

  try {
    const url = new URL("https://factchecktools.googleapis.com/v1alpha1/claims:search");
    url.searchParams.set("query", trimmed);
    url.searchParams.set("key", apiKey.trim());
    url.searchParams.set("languageCode", "en");
    url.searchParams.set("pageSize", "5");

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url.toString(), { signal: controller.signal }).finally(() =>
      clearTimeout(timeoutId)
    );

    if (!response.ok) return [];

    const data = (await response.json()) as {
      claims?: Array<{
        text?: string;
        claimReview?: Array<{
          publisher?: { name?: string; site?: string };
          url?: string;
          title?: string;
          reviewDate?: string;
          textualRating?: string;
        }>;
      }>;
    };

    const items: FactCheckReviewItem[] = [];
    for (const claim of data.claims || []) {
      for (const review of claim.claimReview || []) {
        if (review.url && isValidHttpUrl(review.url)) {
          items.push({
            claimText: claim.text || trimmed,
            publisherName: review.publisher?.name || review.publisher?.site || "Fact Checker",
            url: review.url,
            title: review.title || `Fact check by ${review.publisher?.name || "Publisher"}`,
            reviewDate: review.reviewDate || null,
            textualRating: review.textualRating || "Reviewed",
          });
        }
      }
    }
    return items.slice(0, 5);
  } catch {
    return [];
  }
}

async function generateWithRetry(
  fn: () => Promise<GenerateContentResponse>,
  maxRetries = 1
): Promise<GenerateContentResponse> {
  let delayMs = 800;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const shouldRetry = (status === 500 || status === 503) && attempt < maxRetries;
      if (!shouldRetry) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      delayMs *= 2;
    }
  }
  throw new Error("Verification engine failed after retries.");
}

function getErrorStatus(err: unknown): number {
  if (typeof err === "object" && err !== null && "status" in err) {
    return Number((err as { status?: unknown }).status) || 0;
  }
  return 0;
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? "");
}

function safeParseModelJson(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
      } catch {
        // Fall through to structured error
      }
    }
    throw new Error("Verification engine returned malformed JSON. Please retry the request.");
  }
}

const FORENSIC_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    verdict: {
      type: Type.STRING,
      enum: [
        "FAKE: AI-GENERATED",
        "REAL",
        "FAKE",
        "MISLEADING",
        "UNVERIFIED (INSUFFICIENT EVIDENCE)",
      ],
    },
    confidence_score: { type: Type.NUMBER },
    executive_summary: { type: Type.STRING },
    ai_detection: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        is_ai_generated: { type: Type.BOOLEAN },
        deepfake_score: { type: Type.NUMBER },
        genai_score: { type: Type.NUMBER },
        provider: { type: Type.STRING },
        details: { type: Type.STRING },
      },
      required: [
        "is_ai_generated",
        "deepfake_score",
        "genai_score",
        "provider",
        "details",
      ],
    },
    extracted_text: { type: Type.STRING, nullable: true },
    asr_transcript: { type: Type.STRING, nullable: true },
    claims: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          claim_id: { type: Type.STRING },
          statement: { type: Type.STRING },
          search_query: { type: Type.STRING },
          modality_source: { type: Type.STRING },
        },
        required: ["claim_id", "statement", "search_query", "modality_source"],
      },
    },
    evidence_comparisons: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          claim_id: { type: Type.STRING },
          claim_text: { type: Type.STRING },
          source_title: { type: Type.STRING },
          source_publisher: { type: Type.STRING },
          source_url: { type: Type.STRING },
          published_date: { type: Type.STRING, nullable: true },
          snippet: { type: Type.STRING },
          nli_label: {
            type: Type.STRING,
            enum: ["ENTAILMENT", "CONTRADICTION", "NEUTRAL"],
          },
          nli_confidence: { type: Type.NUMBER },
          source_type: { type: Type.STRING },
        },
        required: [
          "claim_id",
          "claim_text",
          "source_title",
          "source_publisher",
          "source_url",
          "snippet",
          "nli_label",
          "nli_confidence",
          "source_type",
        ],
      },
    },
    citations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    warnings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    "verdict",
    "confidence_score",
    "executive_summary",
    "claims",
    "evidence_comparisons",
    "citations",
    "warnings",
  ],
};

const SYSTEM_INSTRUCTION = `You are Veritas AI, a 6-Stage Multimodal Forensic & Fact-Checking Engine executing an end-to-end verification pipeline:
- Stage 1: Input Validation & Ingestion (text, image, or video_url).
- Stage 2: Synthetic & Deepfake Forensics (for image or video_url inputs, inspect visual artifacts, lighting inconsistencies, anatomical/texture anomalies, or known synthetic media signatures to estimate deepfake_score and genai_score in [0.0, 1.0]. If max >= 0.75, set is_ai_generated=true and verdict="FAKE: AI-GENERATED").
- Stage 3: Content & Claim Extraction (extract OCR text if image/video has text overlays, reconstruct/infer spoken ASR transcript if video_url, and extract up to 5 atomic, objectively verifiable factual claims with sequential claim_id 'C1', 'C2', etc. and optimized search_query).
- Stage 4: Evidence & Fact-Check Retrieval (use Google Search grounding and any provided Google Fact Check API reviews to retrieve real, authoritative fact-checks, news articles, and scientific/reference sources with valid HTTP/HTTPS URLs).
- Stage 5 & 6: Semantic NLI Scoring & Verdict Calibration (score each retrieved source against its claim as 'ENTAILMENT', 'CONTRADICTION', or 'NEUTRAL' with nli_confidence in [0.0, 1.0], and calibrate final verdict among: "FAKE: AI-GENERATED", "REAL", "FAKE", "MISLEADING", or "UNVERIFIED (INSUFFICIENT EVIDENCE)").

CRITICAL RULES:
1. Every source_url in evidence_comparisons and citations MUST be a real, valid, publicly accessible HTTP/HTTPS URL discovered via Google Search grounding, provided Fact Check API reviews, or authoritative domains. Never invent fake URLs.
2. Return strictly valid JSON matching the requested responseSchema.`;

interface AnalyzeBody {
  inputType?: string;
  textContent?: string;
  videoUrl?: string;
  imageBase64?: string;
  imageMimeType?: string;
  imageName?: string;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: "75mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  app.post("/api/analyze", async (req: Request, res: Response) => {
    const started = performance.now();
    const requestId = crypto.randomUUID();

    try {
      const body = (req.body || {}) as AnalyzeBody;
      const inputType = body.inputType;

      if (inputType !== "text" && inputType !== "image" && inputType !== "video_url") {
        res.status(400).json({ error: "Invalid inputType. Expected 'text', 'image', or 'video_url'." });
        return;
      }

      const userParts: Part[] = [];
      let submittedTextForFallback: string | null = null;
      let sightengineResult: SightengineDetection | null = null;
      let factCheckReviews: FactCheckReviewItem[] = [];

      if (inputType === "text") {
        const textContent = (body.textContent || "").trim();
        if (textContent.length < 10) {
          res.status(400).json({ error: "Please provide at least 10 characters of text to verify." });
          return;
        }
        if (textContent.length > 25000) {
          res.status(400).json({ error: "Submitted text exceeds the 25,000 character limit." });
          return;
        }
        submittedTextForFallback = textContent;
        factCheckReviews = await runGoogleFactCheckSearch(textContent);

        const factCheckContext =
          factCheckReviews.length > 0
            ? `\n\nPRE-RETRIEVED GOOGLE FACT CHECK API REVIEWS:\n${JSON.stringify(factCheckReviews, null, 2)}`
            : "";

        userParts.push({
          text: `Analyze the following submitted text claim/article through the 6-stage forensic pipeline:\n\nINPUT_TYPE: text\nTEXT_CONTENT: """${textContent}"""${factCheckContext}\n\nNote: Since input_type is "text", set ai_detection to null and asr_transcript to null. Set extracted_text to the submitted text.`,
        });
      } else if (inputType === "image") {
        const base64 = (body.imageBase64 || "").trim();
        const mimeType = (body.imageMimeType || "image/jpeg").trim();
        const imageName = (body.imageName || "uploaded_image").trim();

        if (!base64) {
          res.status(400).json({ error: "Please select or drop an image file before running verification." });
          return;
        }
        if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
          res.status(400).json({ error: "Unsupported image format. Please upload a JPEG, PNG, or WebP file." });
          return;
        }
        const byteSize = Buffer.byteLength(base64, "base64");
        if (byteSize > MAX_IMAGE_BYTES) {
          res.status(400).json({ error: "Image file exceeds the 50 MB size limit." });
          return;
        }

        sightengineResult = await runSightengineImageCheck(base64, mimeType, imageName);
        const sightengineContext = sightengineResult
          ? `\n\nSTAGE 2 SIGHTENGINE TELEMETRY:\n${JSON.stringify(sightengineResult)}`
          : "";

        userParts.push({
          text: `Analyze the attached image through all 6 stages of the Veritas AI forensic pipeline:\n\nINPUT_TYPE: image\nFILENAME: ${imageName}${sightengineContext}\n\n1. Perform Stage 2 Deepfake & GenAI visual forensic inspection on the image pixels, lighting, hands/faces, text rendering, and diffusion/GAN artifacts. Populate ai_detection with calibrated probabilities (incorporate Sightengine telemetry if provided).\n2. Perform Stage 3 OCR text extraction from the image (populate extracted_text) and extract verifiable factual claims from both visual context and embedded text.\n3. Use Google Search to verify those claims and populate evidence_comparisons and citations.`,
        });
        userParts.push({
          inlineData: {
            mimeType,
            data: base64,
          },
        });
      } else if (inputType === "video_url") {
        const videoUrl = (body.videoUrl || "").trim();
        if (!videoUrl || !isValidHttpUrl(videoUrl)) {
          res.status(400).json({ error: "Please enter a valid HTTP or HTTPS video URL." });
          return;
        }
        factCheckReviews = await runGoogleFactCheckSearch(videoUrl);
        const factCheckContext =
          factCheckReviews.length > 0
            ? `\n\nPRE-RETRIEVED GOOGLE FACT CHECK API REVIEWS:\n${JSON.stringify(factCheckReviews, null, 2)}`
            : "";

        userParts.push({
          text: `Analyze the submitted video URL through all 6 stages of the Veritas AI forensic pipeline:\n\nINPUT_TYPE: video_url\nVIDEO_URL: ${videoUrl}${factCheckContext}\n\nUse Google Search to investigate this video URL, its title, transcript/claims, and any existing fact-checks or news reports about this video. Populate ai_detection (Stage 2 deepfake/GenAI risk assessment with provider "Veritas Multimodal Forensics"), asr_transcript (spoken claims summary/transcript), extracted_text (on-screen text/title), claims, evidence_comparisons, and citations.`,
        });
      }

      const ai = getAiClient();
      const extraWarnings: string[] = [];

      const runModelCall = (model: string, useSearchGrounding: boolean) =>
        generateWithRetry(() =>
          ai.models.generateContent({
            model,
            contents: [{ role: "user", parts: userParts }],
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              ...(useSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
              responseMimeType: "application/json",
              responseSchema: FORENSIC_RESPONSE_SCHEMA,
            },
          })
        );

      let response: GenerateContentResponse;
      try {
        response = await runModelCall(MODEL_NAME, true);
      } catch (primaryErr: unknown) {
        const primaryStatus = getErrorStatus(primaryErr);
        const primaryMsg = getErrorMessage(primaryErr);
        const isQuotaOrDemand =
          primaryStatus === 429 ||
          primaryStatus === 503 ||
          primaryMsg.includes("RESOURCE_EXHAUSTED") ||
          primaryMsg.includes("UNAVAILABLE");

        if (!isQuotaOrDemand) {
          throw primaryErr;
        }

        // Google Search grounding often hits strict free-tier 429 limits; retry without search grounding
        if (primaryStatus === 429 || primaryMsg.includes("RESOURCE_EXHAUSTED")) {
          extraWarnings.push(
            factCheckReviews.length > 0
              ? "Live Google Search grounding quota is reached on the current API tier; verification proceeded using Gemini reasoning and Google Fact Check Tools API reviews."
              : "Live Google Search grounding quota is reached on the current API tier; verification proceeded using Gemini reasoning. Select a billing-enabled API key in Settings > Secrets for live web search."
          );
          try {
            response = await runModelCall(MODEL_NAME, false);
          } catch (secondaryErr: unknown) {
            const secStatus = getErrorStatus(secondaryErr);
            const secMsg = getErrorMessage(secondaryErr);
            if (
              secStatus === 429 ||
              secStatus === 503 ||
              secMsg.includes("RESOURCE_EXHAUSTED") ||
              secMsg.includes("UNAVAILABLE")
            ) {
              response = await runModelCall("gemini-3.5-flash-lite", false);
            } else {
              throw secondaryErr;
            }
          }
        } else {
          // Primary model had a temporary 503 demand spike; fall back to gemini-3.5-flash-lite
          try {
            response = await runModelCall("gemini-3.5-flash-lite", true);
          } catch (liteErr: unknown) {
            const liteStatus = getErrorStatus(liteErr);
            const liteMsg = getErrorMessage(liteErr);
            if (liteStatus === 429 || liteMsg.includes("RESOURCE_EXHAUSTED")) {
              extraWarnings.push(
                factCheckReviews.length > 0
                  ? "Live Google Search grounding quota is reached on the current API tier; verification proceeded using Gemini reasoning and Google Fact Check Tools API reviews."
                  : "Live Google Search grounding quota is reached on the current API tier; verification proceeded using Gemini reasoning. Select a billing-enabled API key in Settings > Secrets for live web search."
              );
              response = await runModelCall("gemini-3.5-flash-lite", false);
            } else {
              throw liteErr;
            }
          }
        }
      }

      const rawJsonText = (response.text || "").trim();
      if (!rawJsonText) {
        res.status(502).json({ error: "Empty forensic response returned from verification engine." });
        return;
      }

      const parsed = safeParseModelJson(rawJsonText);

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const groundedUrls = groundingChunks
        .map((chunk) => chunk?.web?.uri)
        .filter((uri): uri is string => typeof uri === "string" && isValidHttpUrl(uri));

      const comparisons = Array.isArray(parsed.evidence_comparisons)
        ? (parsed.evidence_comparisons as Array<Record<string, unknown>>)
        : [];
      const comparisonUrls = comparisons
        .map((c) => c.source_url)
        .filter((u): u is string => typeof u === "string" && isValidHttpUrl(u));

      const rawCitations = Array.isArray(parsed.citations)
        ? (parsed.citations as unknown[]).filter(
            (u): u is string => typeof u === "string" && isValidHttpUrl(u)
          )
        : [];

      const factCheckUrls = factCheckReviews.map((item) => item.url);

      const mergedCitations = Array.from(
        new Set([...rawCitations, ...comparisonUrls, ...groundedUrls, ...factCheckUrls])
      );

      const finalAiDetection =
        inputType === "text"
          ? null
          : sightengineResult || (parsed.ai_detection as SightengineDetection | null) || null;

      const finalVerdict =
        finalAiDetection?.is_ai_generated && inputType === "image"
          ? "FAKE: AI-GENERATED"
          : parsed.verdict || "UNVERIFIED (INSUFFICIENT EVIDENCE)";

      const elapsedMs = Math.round(performance.now() - started);

      res.json({
        request_id: requestId,
        input_type: inputType,
        verdict: finalVerdict,
        confidence_score: Math.min(1, Math.max(0, Number(parsed.confidence_score ?? 0.5))),
        executive_summary: parsed.executive_summary || "Verification complete.",
        ai_detection: finalAiDetection,
        extracted_text: parsed.extracted_text || submittedTextForFallback,
        asr_transcript: inputType === "video_url" ? parsed.asr_transcript || null : null,
        claims: Array.isArray(parsed.claims) ? parsed.claims : [],
        evidence_comparisons: comparisons,
        citations: mergedCitations,
        warnings: [
          ...extraWarnings,
          ...(Array.isArray(parsed.warnings) ? (parsed.warnings as string[]) : []),
        ],
        processing_time_ms: elapsedMs,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Verification pipeline encountered an unexpected error.";
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status) || 500
          : 500;

      if (message.includes("GEMINI_API_KEY is not configured")) {
        res.status(500).json({ error: message });
        return;
      }
      if (status === 403 || message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")) {
        res.status(403).json({
          error:
            "Gemini API key was rejected. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.",
        });
        return;
      }
      if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "Verification rate limit or quota exceeded. Please wait a moment and try again.",
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (err && typeof err === "object" && "type" in err) {
        const errType = (err as { type?: string }).type;
        if (errType === "entity.parse.failed") {
          res.status(400).json({ error: "Invalid JSON request body." });
          return;
        }
        if (errType === "entity.too.large") {
          res.status(413).json({ error: "Uploaded payload exceeds the maximum allowed size." });
          return;
        }
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const disableHmr = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Veritas AI server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Veritas AI server:", err);
  process.exit(1);
});
