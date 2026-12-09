import type { GroundedFinding, RejectedFinding } from "./grounding";
import type { PlanLLM, Severity } from "./schemas";

export type TrailEntry = {
  step: string;
  at: string;
  model: string;
  prompt_version: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  latency_ms: number;
  est_cost_usd: number;
  rubric?: string;
};

export type ClarifyingQuestion = {
  id: string;
  source_ref: string;
  question: string;
  why_it_matters: string;
  blocking: boolean;
};

export type AssessResponse = {
  findings: GroundedFinding[];
  rejected_findings: RejectedFinding[];
  clarifying_questions: ClarifyingQuestion[];
  not_assessed: { standard_id: string; reason: string }[];
  strengths: string[];
  sources: Record<string, string>;
  trail: TrailEntry;
};

export type ReviewWithSentiment = {
  id: string;
  rating: number;
  text: string;
  publish_time: string;
  relative_time: string;
  author: string;
  author_uri: string | null;
  maps_uri: string | null;
  sentiment?: "negative" | "mixed" | "positive";
  is_negative?: boolean;
};

export type ReviewTheme = {
  theme: string;
  summary: string;
  review_ids: string[];
  category_id: string;
  link_strength: "plausible" | "weak" | "none";
  link_explanation: string;
};

export type ReviewsResponse =
  | {
      status: "ok";
      place: { place_id: string; name: string; address: string; rating: number | null; total_ratings: number | null; maps_uri: string | null; fetched_at: string };
      window_days: number;
      api_review_cap: number;
      reviews_returned: number;
      in_window: ReviewWithSentiment[];
      outside_window: ReviewWithSentiment[];
      themes: ReviewTheme[];
      trail: TrailEntry | null;
    }
  | { status: "unavailable" | "error"; error: string };

export type Decision = "pending" | "confirmed" | "rejected";

export type FindingState = GroundedFinding & {
  decision: Decision;
  final_severity: Severity;
  consultant_note: string;
};

export type PlanAction = PlanLLM["actions"][number] & { severity: Severity; days: number; due_date: string };
export type PlanResponse = Omit<PlanLLM, "actions"> & { actions: PlanAction[]; trail: TrailEntry };

export type ActionLogEntry = { at: string; actor: "consultant" | "system"; action: string };
