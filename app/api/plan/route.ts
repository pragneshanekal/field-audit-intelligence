import { z } from "zod/v4";
import { PlanLLM, Severity } from "@/lib/schemas";
import { getRubric, standardIndex } from "@/lib/rubric";
import { callStructured, LLMError, MODELS } from "@/lib/anthropic";
import { rateLimit } from "@/lib/ratelimit";
import { PLAN_PROMPT_VERSION, PLAN_SYSTEM_PROMPT } from "@/prompts/plan";

export const maxDuration = 60;

const PlanRequest = z.object({
  visit_date: z.string(),
  findings: z
    .array(
      z.object({
        id: z.string().max(10),
        standard_id: z.string().max(20),
        title: z.string().max(300),
        observation: z.string().max(2000),
        severity: Severity,
        consultant_note: z.string().max(1000),
      }),
    )
    .max(30),
  strengths: z.array(z.string().max(400)).max(6),
  review_themes: z
    .array(
      z.object({
        theme: z.string().max(200),
        summary: z.string().max(600),
        category_id: z.string().max(30),
        link_strength: z.enum(["plausible", "weak", "none"]),
        review_count: z.number().int(),
      }),
    )
    .max(10),
  reviews_considered: z.number().int(),
});

export async function POST(req: Request) {
  const limited = rateLimit(req, "plan");
  if (limited) return limited;
  const parsed = PlanRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid plan request." }, { status: 400 });
  const body = parsed.data;
  const rubric = getRubric();
  const idx = standardIndex(rubric);

  const findings = body.findings.filter((f) => idx.has(f.standard_id));
  if (findings.length === 0 && body.strengths.length === 0) {
    return Response.json({ error: "Confirm at least one finding before generating the plan." }, { status: 400 });
  }

  // Deadlines are policy, computed in code from (possibly consultant-adjusted) severity.
  const visit = Date.parse(body.visit_date) || Date.now();
  const deadlines = Object.fromEntries(
    findings.map((f) => {
      const days = rubric.severity_policy[f.severity].deadline_days;
      return [f.id, { days, due_date: new Date(visit + days * 86400000).toISOString().slice(0, 10) }];
    }),
  );

  const userContent = `Location: ${rubric.location.name}, ${rubric.location.address}
Visit date: ${body.visit_date}

<confirmed_findings>
${findings
  .map(
    (f) => `<finding id="${f.id}" severity="${f.severity}" standard="${f.standard_id}: ${idx.get(f.standard_id)!.text}">
Title: ${f.title}
Observation: ${f.observation}${f.consultant_note ? `\nConsultant note: ${f.consultant_note}` : ""}
</finding>`,
  )
  .join("\n")}
</confirmed_findings>

<strengths>
${body.strengths.map((s) => `- ${s}`).join("\n") || "(none recorded)"}
</strengths>

<customer_review_themes sample_size="${body.reviews_considered} public Google reviews from the last 90 days (API returns at most 5)">
${body.review_themes.filter((t) => t.link_strength !== "none").map((t) => `- ${t.theme} (${t.review_count} review(s); may relate to category ${t.category_id}, link ${t.link_strength}): ${t.summary}`).join("\n") || "(none)"}
</customer_review_themes>`;

  try {
    const { data, meta } = await callStructured({
      model: MODELS.reasoning,
      promptVersion: PLAN_PROMPT_VERSION,
      system: PLAN_SYSTEM_PROMPT,
      content: userContent,
      schema: PlanLLM,
      effort: "low",
    });
    const known = new Set(findings.map((f) => f.id));
    const sevOf = Object.fromEntries(findings.map((f) => [f.id, f.severity]));
    const order = { critical: 0, high: 1, medium: 2, low: 3 } as const;
    const actions = data.actions
      .filter((a) => known.has(a.finding_id))
      .map((a) => ({ ...a, severity: sevOf[a.finding_id], ...deadlines[a.finding_id] }))
      .sort((a, b) => order[a.severity as Severity] - order[b.severity as Severity]);

    return Response.json({
      ...data,
      actions,
      trail: { step: "franchisee_plan", at: new Date().toISOString(), rubric: `${rubric.rubric_id}@${rubric.version}`, ...meta },
    });
  } catch (e) {
    const err = e instanceof LLMError ? e : new LLMError("Unexpected error.");
    return Response.json({ error: err.message }, { status: err.status });
  }
}
