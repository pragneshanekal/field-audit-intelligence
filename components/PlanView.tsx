"use client";

import type { Rubric } from "@/lib/rubric";
import type { ActionLogEntry, AssessResponse, FindingState, PlanResponse, TrailEntry } from "@/lib/types";
import { Card, Chip, SeverityBadge } from "./ui";

export function PlanView({ plan, rubric, visitDate, consultant }: { plan: PlanResponse; rubric: Rubric; visitDate: string; consultant: string }) {
  return (
    <article className="space-y-4 print:space-y-3">
      <Card className="print:border-0 print:shadow-none">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">Brand Standards Visit · Corrective Action Plan</p>
        <h2 className="mt-1 text-xl font-semibold">{rubric.location.name}</h2>
        <p className="text-sm text-slate-500">
          {rubric.location.address} · Visit {visitDate}
          {consultant && ` · Field consultant: ${consultant}`}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-800">{plan.opening_summary}</p>
      </Card>

      {plan.actions.length > 0 && (
        <div className="space-y-3">
          {plan.actions.map((a) => (
            <Card key={a.finding_id} className="break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SeverityBadge s={a.severity} />
                  <span className="text-xs text-slate-500">{a.standard_reference}</span>
                </div>
                <span className="text-sm font-semibold">
                  Due {a.due_date} <span className="font-normal text-slate-500">({a.days} days)</span>
                </span>
              </div>
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
                <dt className="text-slate-500">What we observed</dt>
                <dd>{a.what_we_observed}</dd>
                <dt className="text-slate-500">Action requested</dt>
                <dd className="font-medium text-slate-900">{a.corrective_action}</dd>
                <dt className="text-slate-500">How to close it</dt>
                <dd>{a.how_to_verify}</dd>
                <dt className="text-slate-500">Suggested owner</dt>
                <dd>{a.suggested_owner}</dd>
              </dl>
              <p className="mt-2 text-[11px] text-slate-400">Ref {a.finding_id} · evidence on file from this visit</p>
            </Card>
          ))}
        </div>
      )}

      {plan.customer_feedback_context && (
        <Card className="bg-violet-50/50">
          <h3 className="text-sm font-semibold">Customer feedback context</h3>
          <p className="mt-1 text-sm text-slate-700">{plan.customer_feedback_context}</p>
        </Card>
      )}

      {plan.recognized_strengths.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold text-emerald-800">What&apos;s working well</h3>
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
            {plan.recognized_strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h3 className="text-sm font-semibold">Questions or disagreement?</h3>
        <p className="mt-1 text-sm text-slate-700">{plan.how_to_dispute}</p>
        <p className="mt-2 text-xs text-slate-400">
          Prepared with AI assistance. Every item was reviewed and confirmed by the field consultant. Deadlines follow brand severity policy ({rubric.rubric_id}@{rubric.version}).
        </p>
      </Card>
    </article>
  );
}

export function TrailView({
  trail,
  log,
  findings,
  assess,
}: {
  trail: TrailEntry[];
  log: ActionLogEntry[];
  findings: FindingState[];
  assess: AssessResponse | null;
}) {
  const cost = trail.reduce((s, t) => s + t.est_cost_usd, 0);
  const latency = trail.reduce((s, t) => s + t.latency_ms, 0);
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="font-semibold">Model calls</h2>
        <p className="mb-2 text-xs text-slate-500">
          {trail.length} calls · est. ${cost.toFixed(4)} · {(latency / 1000).toFixed(1)}s total model time
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1 pr-3">Step</th>
                <th className="pr-3">Model</th>
                <th className="pr-3">Prompt</th>
                <th className="pr-3">Tokens in/out (cached)</th>
                <th className="pr-3">Latency</th>
                <th>Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trail.map((t, i) => (
                <tr key={i}>
                  <td className="py-1 pr-3">{t.step}</td>
                  <td className="pr-3 font-mono">{t.model}</td>
                  <td className="pr-3 font-mono">{t.prompt_version}</td>
                  <td className="pr-3">
                    {t.input_tokens}/{t.output_tokens} ({t.cache_read_tokens})
                  </td>
                  <td className="pr-3">{(t.latency_ms / 1000).toFixed(1)}s</td>
                  <td>${t.est_cost_usd.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Finding → evidence → decision</h2>
        <ul className="mt-2 space-y-2 text-xs">
          {findings.map((f) => (
            <li key={f.id} className="rounded-lg p-2 ring-1 ring-slate-200">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono">{f.id}</span> <strong>{f.title}</strong>
                <Chip tone={f.decision === "confirmed" ? "green" : f.decision === "rejected" ? "red" : "amber"}>{f.decision}</Chip>
                <Chip>
                  AI: {f.severity} → final: {f.final_severity}
                </Chip>
              </div>
              {f.evidence.map((e, i) => (
                <p key={i} className="mt-1 text-slate-600">
                  <span className="font-mono text-slate-400">{e.source_ref}</span>: “{e.quote}”{" "}
                  {assess?.sources[e.source_ref] && <span className="text-slate-400">(full source: “{assess.sources[e.source_ref]}”)</span>}
                </p>
              ))}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="font-semibold">Activity log</h2>
        <ul className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-600">
          {log.map((l, i) => (
            <li key={i}>
              {l.at.slice(11, 19)} [{l.actor}] {l.action}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
