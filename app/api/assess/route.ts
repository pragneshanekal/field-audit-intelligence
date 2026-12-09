import { AssessmentLLM, AuditInput } from "@/lib/schemas";
import { getRubric, rubricForPrompt } from "@/lib/rubric";
import { buildSources, groundAndApplyPolicy, sourcesForPrompt } from "@/lib/grounding";
import { callStructured, LLMError, MODELS } from "@/lib/anthropic";
import { rateLimit } from "@/lib/ratelimit";
import { ASSESS_PROMPT_VERSION, assessSystemPrompt, assessUserMessage } from "@/prompts/assess";

export const maxDuration = 60;

export async function POST(req: Request) {
  const limited = rateLimit(req, "assess");
  if (limited) return limited;

  const parsed = AuditInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid audit input." }, { status: 400 });
  const input = parsed.data;

  const rubric = getRubric();
  const sources = buildSources(input);
  if (sources.size === 0) {
    return Response.json({ error: "Add at least one checklist result, note, or photo description first." }, { status: 400 });
  }

  try {
    const { data, meta } = await callStructured({
      model: MODELS.reasoning,
      promptVersion: ASSESS_PROMPT_VERSION,
      system: assessSystemPrompt(rubricForPrompt(rubric)),
      content: assessUserMessage(
        { visit_date: input.visit_date, consultant: input.consultant, location: rubric.location.name },
        sourcesForPrompt(sources),
      ),
      schema: AssessmentLLM,
      effort: "medium",
    });

    const { accepted, rejected } = groundAndApplyPolicy(data, sources, rubric);
    const answered = new Set(input.clarifications.map((c) => c.question.trim().toLowerCase()));
    const questions = data.clarifying_questions
      .filter((q) => !answered.has(q.question.trim().toLowerCase()))
      .slice(0, 6)
      .map((q, i) => ({ ...q, id: `C${input.clarifications.length + i + 1}` }));

    return Response.json({
      findings: accepted,
      rejected_findings: rejected,
      clarifying_questions: questions,
      not_assessed: data.not_assessed,
      strengths: data.strengths,
      sources: Object.fromEntries(sources),
      trail: {
        step: "assess",
        at: new Date().toISOString(),
        rubric: `${rubric.rubric_id}@${rubric.version}`,
        ...meta,
      },
    });
  } catch (e) {
    const err = e instanceof LLMError ? e : new LLMError("Unexpected error.");
    return Response.json({ error: err.message }, { status: err.status });
  }
}
