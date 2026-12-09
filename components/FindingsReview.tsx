"use client";

import type { Severity } from "@/lib/schemas";
import type { AssessResponse, ClarifyingQuestion, FindingState, ReviewTheme } from "@/lib/types";
import { Button, Card, Chip, SeverityBadge, Spinner } from "./ui";

export function ClarifyPanel({
  questions,
  answers,
  setAnswers,
  onSubmit,
  busy,
}: {
  questions: ClarifyingQuestion[];
  answers: Record<string, string>;
  setAnswers: (a: Record<string, string>) => void;
  onSubmit: () => void;
  busy: boolean;
}) {
  if (!questions.length) return null;
  const anyAnswered = questions.some((q) => answers[q.id]?.trim());
  return (
    <Card className="border-amber-300 bg-amber-50/40">
      <h2 className="font-semibold text-amber-950">The assistant needs a few answers before deciding</h2>
      <p className="mb-3 text-xs text-amber-900/80">
        It won&apos;t guess a finding from thin input. Answer what you can. &quot;Didn&apos;t check&quot; is a valid answer, and that standard is then marked not assessed.
      </p>
      <ol className="space-y-3">
        {questions.map((q) => (
          <li key={q.id} className="rounded-lg bg-white p-3 ring-1 ring-amber-200">
            <div className="flex flex-wrap items-center gap-1.5">
              {q.blocking && <Chip tone="red">Blocking: possible serious finding</Chip>}
              <Chip>re: {q.source_ref}</Chip>
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-900">{q.question}</p>
            <p className="text-xs text-slate-500">{q.why_it_matters}</p>
            <div className="mt-2 flex gap-2">
              <input
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                placeholder="Your answer…"
                className="flex-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-sm"
              />
              <button className="text-xs text-slate-500 underline" onClick={() => setAnswers({ ...answers, [q.id]: "Didn't check / unknown" })}>
                didn&apos;t check
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={onSubmit} disabled={busy || !anyAnswered}>
          Re-assess with answers
        </Button>
        {busy && <Spinner label="Re-assessing…" />}
      </div>
    </Card>
  );
}

export function FindingsList({
  findings,
  setFinding,
  assess,
  themes,
}: {
  findings: FindingState[];
  setFinding: (id: string, patch: Partial<FindingState>, logMsg?: string) => void;
  assess: AssessResponse;
  themes: ReviewTheme[];
}) {
  return (
    <div className="space-y-3">
      {findings.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600">No supported findings yet. Answer the open questions above, or add more detail to the audit input.</p>
        </Card>
      )}
      {findings.map((f) => {
        const related = themes.filter((t) => t.category_id === f.category_id && t.link_strength !== "none");
        return (
          <Card key={f.id} className={f.decision === "rejected" ? "opacity-50" : f.decision === "pending" ? "ring-2 ring-orange-300" : ""}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-400">{f.id}</span>
              <SeverityBadge s={f.final_severity} />
              {f.final_severity !== f.severity && <Chip tone="blue">AI suggested {f.severity}</Chip>}
              <Chip tone={f.confidence === "high" ? "green" : f.confidence === "medium" ? "amber" : "red"}>{f.confidence} confidence</Chip>
              <Chip>
                {f.standard_id} · {f.category_name}
              </Chip>
              {f.requires_human_review ? <Chip tone="amber">Needs your judgment</Chip> : <Chip tone="green">Auto-determined</Chip>}
              <Chip tone="green" title="Every quote was verified verbatim against your input">
                ✓ evidence verified
              </Chip>
            </div>

            <h3 className="mt-2 font-semibold text-slate-900">{f.title}</h3>
            <p className="text-sm text-slate-700">{f.observation}</p>

            <div className="mt-2 space-y-1">
              {f.evidence.map((e, i) => (
                <blockquote key={i} className="border-l-2 border-slate-300 pl-2 text-xs text-slate-600">
                  <span className="font-mono text-slate-400">{e.source_ref}</span> &ldquo;{e.quote}&rdquo;
                </blockquote>
              ))}
            </div>

            <p className="mt-2 text-xs text-slate-500">
              <strong>Why {f.severity}:</strong> {f.severity_rationale}
            </p>
            {f.requires_human_review && (
              <p className="mt-1 text-xs text-orange-800">
                <strong>Flagged for review:</strong> {f.review_reasons.join(" · ")}
              </p>
            )}

            {related.length > 0 && (
              <div className="mt-2 rounded-md bg-violet-50 p-2 text-xs text-violet-900 ring-1 ring-violet-200">
                <strong>Customer signal (context, not evidence):</strong>{" "}
                {related.map((t) => `"${t.theme}" (${t.review_ids.length} review${t.review_ids.length > 1 ? "s" : ""})`).join(", ")}. Recent public reviews mention themes in this category,
                which is consistent with this finding but doesn&apos;t corroborate it.
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <Button
                variant={f.decision === "confirmed" ? "primary" : "secondary"}
                onClick={() => setFinding(f.id, { decision: "confirmed" }, `Confirmed ${f.id} (${f.final_severity})`)}
              >
                {f.decision === "confirmed" ? "✓ Confirmed" : "Confirm"}
              </Button>
              <Button variant="danger" onClick={() => setFinding(f.id, { decision: "rejected" }, `Rejected ${f.id}`)}>
                {f.decision === "rejected" ? "Rejected" : "Reject"}
              </Button>
              <label className="flex items-center gap-1 text-xs text-slate-600">
                Severity
                <select
                  value={f.final_severity}
                  onChange={(e) => setFinding(f.id, { final_severity: e.target.value as Severity }, `Changed ${f.id} severity ${f.final_severity} → ${e.target.value}`)}
                  className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                >
                  {(["critical", "high", "medium", "low"] as Severity[]).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <input
                value={f.consultant_note}
                onChange={(e) => setFinding(f.id, { consultant_note: e.target.value })}
                placeholder="Consultant note (optional, shown to franchisee)"
                className="min-w-[12rem] flex-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
              />
            </div>
          </Card>
        );
      })}

      {assess.rejected_findings.length > 0 && (
        <details className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-slate-700">
            {assess.rejected_findings.length} AI-proposed finding(s) discarded by the grounding check
          </summary>
          <p className="mt-1 text-slate-500">These cited evidence that couldn&apos;t be found verbatim in your input, so they never reach you as findings.</p>
          <ul className="mt-2 space-y-1">
            {assess.rejected_findings.map((r, i) => (
              <li key={i}>
                <strong>{r.title}</strong> ({r.standard_id}): {r.reasons.join("; ")}
              </li>
            ))}
          </ul>
        </details>
      )}

      {(assess.not_assessed.length > 0 || assess.strengths.length > 0) && (
        <Card className="grid gap-4 text-sm sm:grid-cols-2">
          {assess.strengths.length > 0 && (
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">Strengths recorded</h3>
              <ul className="list-disc space-y-0.5 pl-4 text-slate-700">
                {assess.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {assess.not_assessed.length > 0 && (
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Not assessed (insufficient input)</h3>
              <ul className="space-y-0.5 text-slate-600">
                {assess.not_assessed.map((n, i) => (
                  <li key={i}>
                    <span className="font-mono text-xs">{n.standard_id}</span>: {n.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
