import { z } from "zod/v4";

/* ------------------------------------------------------------------ */
/* Audit input (what the consultant submits)                           */
/* ------------------------------------------------------------------ */

export const ChecklistStatus = z.enum(["pass", "fail", "unsure", "not_observed"]);
export type ChecklistStatus = z.infer<typeof ChecklistStatus>;

export const AuditInput = z.object({
  visit_date: z.string(),
  consultant: z.string().max(80),
  checklist: z
    .array(
      z.object({
        standard_id: z.string().max(20),
        status: ChecklistStatus,
        note: z.string().max(1000),
      }),
    )
    .max(60),
  general_notes: z.string().max(6000),
  photo_observations: z
    .array(
      z.object({
        id: z.string().max(10),
        text: z.string().max(1500),
        origin: z.enum(["consultant_description", "vision_draft_confirmed"]),
      }),
    )
    .max(10),
  clarifications: z
    .array(
      z.object({
        id: z.string().max(10),
        question: z.string().max(600),
        answer: z.string().max(1500),
      }),
    )
    .max(30),
});
export type AuditInput = z.infer<typeof AuditInput>;

/* ------------------------------------------------------------------ */
/* LLM output: assessment (structured outputs; all fields required)    */
/* ------------------------------------------------------------------ */

export const Severity = z.enum(["critical", "high", "medium", "low"]);
export type Severity = z.infer<typeof Severity>;

export const AssessmentLLM = z.object({
  findings: z.array(
    z.object({
      standard_id: z.string(),
      title: z.string(),
      observation: z.string(),
      evidence: z.array(
        z.object({
          source_ref: z.string(),
          quote: z.string(),
        }),
      ),
      severity: Severity,
      severity_rationale: z.string(),
      confidence: z.enum(["high", "medium", "low"]),
      needs_human_judgment: z.boolean(),
      human_judgment_reason: z.string(),
    }),
  ),
  clarifying_questions: z.array(
    z.object({
      source_ref: z.string(),
      question: z.string(),
      why_it_matters: z.string(),
      blocking: z.boolean(),
    }),
  ),
  not_assessed: z.array(
    z.object({
      standard_id: z.string(),
      reason: z.string(),
    }),
  ),
  strengths: z.array(z.string()),
});
export type AssessmentLLM = z.infer<typeof AssessmentLLM>;

/* ------------------------------------------------------------------ */
/* LLM output: review themes                                           */
/* ------------------------------------------------------------------ */

export const ReviewThemesLLM = z.object({
  per_review: z.array(
    z.object({
      review_id: z.string(),
      sentiment: z.enum(["negative", "mixed", "positive"]),
    }),
  ),
  themes: z.array(
    z.object({
      theme: z.string(),
      summary: z.string(),
      review_ids: z.array(z.string()),
      category_id: z.string(),
      link_strength: z.enum(["plausible", "weak", "none"]),
      link_explanation: z.string(),
    }),
  ),
});
export type ReviewThemesLLM = z.infer<typeof ReviewThemesLLM>;

/* ------------------------------------------------------------------ */
/* LLM output: franchisee action plan                                  */
/* ------------------------------------------------------------------ */

export const PlanLLM = z.object({
  opening_summary: z.string(),
  actions: z.array(
    z.object({
      finding_id: z.string(),
      what_we_observed: z.string(),
      standard_reference: z.string(),
      corrective_action: z.string(),
      how_to_verify: z.string(),
      suggested_owner: z.string(),
    }),
  ),
  customer_feedback_context: z.string(),
  recognized_strengths: z.array(z.string()),
  how_to_dispute: z.string(),
});
export type PlanLLM = z.infer<typeof PlanLLM>;

/* ------------------------------------------------------------------ */
/* LLM output: photo draft observation                                 */
/* ------------------------------------------------------------------ */

export const VisionLLM = z.object({
  observation: z.string(),
  visible_issues: z.array(z.string()),
  cannot_determine: z.array(z.string()),
});
export type VisionLLM = z.infer<typeof VisionLLM>;
