export type InputMode = "text" | "image" | "video_url";

export type VerdictType =
  | "FAKE: AI-GENERATED"
  | "REAL"
  | "FAKE"
  | "MISLEADING"
  | "UNVERIFIED (INSUFFICIENT EVIDENCE)";

export type NliLabel = "ENTAILMENT" | "CONTRADICTION" | "NEUTRAL";

export interface AiDetectionResult {
  is_ai_generated: boolean;
  deepfake_score: number;
  genai_score: number;
  provider: string;
  details: string;
}

export interface ClaimItem {
  claim_id: string;
  statement: string;
  search_query: string;
  modality_source: string;
}

export interface EvidenceComparison {
  claim_id: string;
  claim_text: string;
  source_title: string;
  source_publisher: string;
  source_url: string;
  published_date?: string | null;
  snippet: string;
  nli_label: NliLabel;
  nli_confidence: number;
  source_type: string;
}

export interface ForensicAnalysisResult {
  request_id: string;
  input_type: InputMode;
  verdict: VerdictType;
  confidence_score: number;
  executive_summary: string;
  ai_detection: AiDetectionResult | null;
  extracted_text: string | null;
  asr_transcript: string | null;
  claims: ClaimItem[];
  evidence_comparisons: EvidenceComparison[];
  citations: string[];
  warnings: string[];
  processing_time_ms: number;
}

export interface SavedCase {
  id: string;
  title: string;
  createdAt: string;
  inputType: InputMode;
  inputPreview: string;
  result: ForensicAnalysisResult;
}
