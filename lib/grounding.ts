import type { AssessmentLLM, AuditInput, Severity } from "./schemas";
import type { Rubric } from "./rubric";
import { standardIndex } from "./rubric";

/**
 * Every piece of consultant input becomes an addressable "source" the model must cite.
 * Findings are only accepted if each cited quote is found verbatim (after normalisation)
 * in the source it claims to come from. This is the main guard against fabricated findings.
 */
export function buildSources(input: AuditInput): Map<string, string> {
  const sources = new Map<string, string>();
  for (const item of input.checklist) {
    if (item.status === "not_observed" && !item.note.trim()) continue;
    sources.set(`checklist:${item.standard_id}`, `status=${item.status}. ${item.note}`.trim());
  }
  if (input.general_notes.trim()) sources.set("notes", input.general_notes.trim());
  for (const p of input.photo_observations) {
    if (p.text.trim()) sources.set(`photo:${p.id}`, p.text.trim());
  }
  for (const c of input.clarifications) {
    if (c.answer.trim()) sources.set(`clarification:${c.id}`, `Q: ${c.question}\nA: ${c.answer.trim()}`);
  }
  return sources;
}

export function sourcesForPrompt(sources: Map<string, string>): string {
  if (sources.size === 0) return "(no input provided)";
  return [...sources.entries()].map(([ref, text]) => `<source ref="${ref}">\n${text}\n</source>`).join("\n");
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’“”"'`]/g, "")
    .replace(/[^\p{L}\p{N}°%.]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export type GroundedFinding = AssessmentLLM["findings"][number] & {
  id: string;
  category_id: string;
  category_name: string;
  standard_text: string;
  deadline_days: number;
  requires_human_review: boolean;
  review_reasons: string[];
  grounding: { checked_quotes: number; status: "verified" };
};

export type RejectedFinding = {
  title: string;
  standard_id: string;
  reasons: string[];
};

/**
 * Deterministic policy layer. The model proposes; code decides:
 *  - drop findings whose standard doesn't exist or whose evidence can't be located verbatim
 *  - force human review for critical/high severity, low confidence, or model-flagged ambiguity
 *  - deadlines come from the brand's severity policy, never from the model
 */
export function groundAndApplyPolicy(
  llm: AssessmentLLM,
  sources: Map<string, string>,
  rubric: Rubric,
): { accepted: GroundedFinding[]; rejected: RejectedFinding[] } {
  const idx = standardIndex(rubric);
  const normSources = new Map([...sources.entries()].map(([k, v]) => [k, norm(v)]));
  const accepted: GroundedFinding[] = [];
  const rejected: RejectedFinding[] = [];

  llm.findings.forEach((f) => {
    const reasons: string[] = [];
    const std = idx.get(f.standard_id);
    if (!std) reasons.push(`Unknown standard "${f.standard_id}"`);
    if (f.evidence.length === 0) reasons.push("No evidence cited");
    for (const e of f.evidence) {
      const src = normSources.get(e.source_ref);
      if (!src) {
        reasons.push(`Cited source "${e.source_ref}" does not exist`);
        continue;
      }
      const q = norm(e.quote);
      if (q.length < 3 || !src.includes(q)) {
        reasons.push(`Quote not found in ${e.source_ref}: "${e.quote.slice(0, 80)}"`);
      }
    }
    if (reasons.length || !std) {
      rejected.push({ title: f.title, standard_id: f.standard_id, reasons });
      return;
    }

    const policy = rubric.severity_policy[f.severity as Severity];
    const reviewReasons: string[] = [];
    if (policy.always_requires_human_review) reviewReasons.push(`${f.severity} severity always requires consultant sign-off`);
    if (f.confidence === "low") reviewReasons.push("Model confidence is low");
    if (f.needs_human_judgment) reviewReasons.push(f.human_judgment_reason || "Model flagged for judgment");

    accepted.push({
      ...f,
      id: `F${accepted.length + 1}`,
      category_id: std.category_id,
      category_name: std.category_name,
      standard_text: std.text,
      deadline_days: policy.deadline_days,
      requires_human_review: reviewReasons.length > 0,
      review_reasons: reviewReasons,
      grounding: { checked_quotes: f.evidence.length, status: "verified" },
    });
  });

  return { accepted, rejected };
}
