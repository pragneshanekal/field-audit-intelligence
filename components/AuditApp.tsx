"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import rubricJson from "@/config/rubrics/wolf-creek-golf.json";
import type { Rubric } from "@/lib/rubric";
import type { AuditInput } from "@/lib/schemas";
import type { ActionLogEntry, AssessResponse, FindingState, PlanResponse, ReviewsResponse, TrailEntry } from "@/lib/types";
import { EXAMPLE_VISIT } from "@/lib/example";
import { CaptureForm, type ChecklistState, type Photo } from "./CaptureForm";
import { ClarifyPanel, FindingsList } from "./FindingsReview";
import { PlanView, TrailView } from "./PlanView";
import { ReviewsPanel } from "./ReviewsPanel";
import { Button, Card, Spinner } from "./ui";

const rubric = rubricJson as Rubric;
type Step = "capture" | "review" | "report";

const emptyChecklist = (): ChecklistState =>
  Object.fromEntries(rubric.categories.flatMap((c) => c.standards.map((s) => [s.id, { status: "not_observed" as const, note: "" }])));

const today = () => new Date().toISOString().slice(0, 10);

export default function AuditApp() {
  const [step, setStep] = useState<Step>("capture");
  const [reportTab, setReportTab] = useState<"plan" | "trail">("plan");
  const [visitDate, setVisitDate] = useState(today());
  const [consultant, setConsultant] = useState("");
  const [checklist, setChecklist] = useState<ChecklistState>(emptyChecklist);
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [clarifications, setClarifications] = useState<AuditInput["clarifications"]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const [assess, setAssess] = useState<AssessResponse | null>(null);
  const [findings, setFindings] = useState<FindingState[]>([]);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [reviews, setReviews] = useState<ReviewsResponse | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(true);

  const [trail, setTrail] = useState<TrailEntry[]>([]);
  const [log, setLog] = useState<ActionLogEntry[]>([]);
  const [busy, setBusy] = useState<null | "assess" | "plan">(null);
  const [error, setError] = useState<string | null>(null);

  const addLog = useCallback((actor: ActionLogEntry["actor"], action: string) => setLog((l) => [...l, { at: new Date().toISOString(), actor, action }]), []);
  const addTrail = useCallback((t: TrailEntry | null) => t && setTrail((x) => [...x, t]), []);

  const loadReviews = useCallback(async () => {
    try {
      const res = await fetch("/api/reviews");
      const json = (await res.json()) as ReviewsResponse;
      setReviews(json);
      if (json.status === "ok") {
        addTrail(json.trail);
        addLog("system", `Pulled ${json.reviews_returned} Google reviews (${json.in_window.length} within ${json.window_days} days)`);
      }
    } catch {
      setReviews({ status: "error", error: "Network error" });
    } finally {
      setReviewsLoading(false);
    }
  }, [addLog, addTrail]);

  useEffect(() => {
    // Fetch on mount; state is only set after the await resolves (async external data).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadReviews();
  }, [loadReviews]);

  const themes = reviews?.status === "ok" ? reviews.themes : [];

  function buildInput(extraClarifications = clarifications): AuditInput {
    return {
      visit_date: visitDate,
      consultant,
      checklist: Object.entries(checklist).map(([standard_id, v]) => ({ standard_id, ...v })),
      general_notes: notes,
      photo_observations: photos,
      clarifications: extraClarifications,
    };
  }

  async function runAssess(extraClarifications = clarifications) {
    setBusy("assess");
    setError(null);
    setPlan(null);
    try {
      const res = await fetch("/api/assess", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildInput(extraClarifications)) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Assessment failed");
      const a = json as AssessResponse;
      setAssess(a);
      addTrail(a.trail);
      setFindings(
        a.findings.map((f) => ({
          ...f,
          // Policy: grounded, non-serious, confident findings are pre-accepted; the rest wait for the consultant.
          decision: f.requires_human_review ? "pending" : "confirmed",
          final_severity: f.severity,
          consultant_note: "",
        })),
      );
      setAnswers({});
      addLog(
        "system",
        `Assessment: ${a.findings.length} findings (${a.findings.filter((f) => f.requires_human_review).length} need review), ${a.clarifying_questions.length} questions, ${a.rejected_findings.length} discarded by grounding check`,
      );
      setStep("review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Assessment failed");
    } finally {
      setBusy(null);
    }
  }

  function submitAnswers() {
    if (!assess) return;
    const newOnes = assess.clarifying_questions
      .filter((q) => answers[q.id]?.trim())
      .map((q) => ({ id: q.id, question: q.question, answer: answers[q.id].trim() }));
    const all = [...clarifications, ...newOnes];
    setClarifications(all);
    newOnes.forEach((c) => addLog("consultant", `Answered ${c.id}: "${c.answer}"`));
    runAssess(all);
  }

  function setFinding(id: string, patch: Partial<FindingState>, msg?: string) {
    setFindings((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    if (msg) addLog("consultant", msg);
  }

  const pending = findings.filter((f) => f.decision === "pending").length;
  const confirmed = findings.filter((f) => f.decision === "confirmed");
  const openBlocking = assess?.clarifying_questions.filter((q) => q.blocking).length ?? 0;

  async function runPlan() {
    setBusy("plan");
    setError(null);
    try {
      const inWindow = reviews?.status === "ok" ? reviews.in_window.length : 0;
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visit_date: visitDate,
          findings: confirmed.map((f) => ({
            id: f.id,
            standard_id: f.standard_id,
            title: f.title,
            observation: f.observation,
            severity: f.final_severity,
            consultant_note: f.consultant_note,
          })),
          strengths: assess?.strengths.slice(0, 6) ?? [],
          review_themes: themes.map((t) => ({ theme: t.theme, summary: t.summary, category_id: t.category_id, link_strength: t.link_strength, review_count: t.review_ids.length })),
          reviews_considered: inWindow,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Plan generation failed");
      setPlan(json);
      addTrail(json.trail);
      addLog("system", `Generated franchisee plan with ${json.actions.length} actions`);
      setStep("report");
      setReportTab("plan");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Plan generation failed");
    } finally {
      setBusy(null);
    }
  }

  function loadExample() {
    const c = emptyChecklist();
    EXAMPLE_VISIT.checklist.forEach((i) => (c[i.standard_id] = { status: i.status, note: i.note }));
    setChecklist(c);
    setNotes(EXAMPLE_VISIT.general_notes);
    setPhotos(EXAMPLE_VISIT.photo_observations);
    setConsultant(EXAMPLE_VISIT.consultant);
    setClarifications([]);
    addLog("consultant", "Loaded example visit notes");
  }

  function reset() {
    setChecklist(emptyChecklist());
    setNotes("");
    setPhotos([]);
    setClarifications([]);
    setAssess(null);
    setFindings([]);
    setPlan(null);
    setStep("capture");
    setLog([]);
    setTrail((t) => t.filter((x) => x.step === "review_themes"));
  }

  function exportJson() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exported_at: new Date().toISOString(),
            location: rubric.location,
            rubric: `${rubric.rubric_id}@${rubric.version}`,
            input: buildInput(),
            assessment: assess,
            consultant_decisions: findings.map((f) => ({ id: f.id, decision: f.decision, ai_severity: f.severity, final_severity: f.final_severity, note: f.consultant_note })),
            customer_signal: reviews?.status === "ok" ? { in_window: reviews.in_window, themes: reviews.themes } : null,
            franchisee_plan: plan,
            model_calls: trail,
            activity_log: log,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `audit-wolf-creek-${visitDate}.json`;
    a.click();
    addLog("consultant", "Exported audit record (JSON)");
  }

  const totalCost = useMemo(() => trail.reduce((s, t) => s + t.est_cost_usd, 0), [trail]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Field Audit Intelligence <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">POC</span>
            </h1>
            <p className="text-xs text-slate-500">
              {rubric.location.name} · {rubric.location.address}
            </p>
          </div>
          <nav className="flex items-center gap-1 text-xs" aria-label="Progress">
            {(
              [
                ["capture", "1 Capture"],
                ["review", "2 Clarify & review"],
                ["report", "3 Franchisee plan"],
              ] as [Step, string][]
            ).map(([s, label]) => (
              <button
                key={s}
                disabled={(s === "review" && !assess) || (s === "report" && !plan)}
                onClick={() => setStep(s)}
                className={`rounded-full px-3 py-1 font-medium ${step === s ? "bg-emerald-800 text-white" : "text-slate-600 hover:bg-slate-100 disabled:text-slate-300"}`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-4 lg:grid-cols-[1fr_340px] print:block">
        <div className="min-w-0 space-y-4">
          {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 print:hidden">{error}</div>}

          {step === "capture" && (
            <>
              <Card className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-slate-600">
                  Visit date
                  <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5 text-sm" />
                </label>
                <label className="text-xs text-slate-600">
                  Consultant
                  <input value={consultant} onChange={(e) => setConsultant(e.target.value)} placeholder="Name" className="mt-1 block rounded-md border border-slate-200 px-2 py-1.5 text-sm" />
                </label>
                <div className="ml-auto flex gap-2">
                  <Button variant="secondary" onClick={loadExample}>
                    Load example visit
                  </Button>
                  <Button variant="ghost" onClick={reset}>
                    Clear
                  </Button>
                </div>
              </Card>
              <CaptureForm rubric={rubric} checklist={checklist} setChecklist={setChecklist} notes={notes} setNotes={setNotes} photos={photos} setPhotos={setPhotos} onTrail={addTrail} />
              <div className="sticky bottom-0 -mx-4 flex items-center gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
                <Button onClick={() => runAssess()} disabled={busy !== null}>
                  Assess visit →
                </Button>
                {busy === "assess" && <Spinner label="Checking input against brand standards (~15–30s)…" />}
              </div>
            </>
          )}

          {step === "review" && assess && (
            <>
              <ClarifyPanel questions={assess.clarifying_questions} answers={answers} setAnswers={setAnswers} onSubmit={submitAnswers} busy={busy === "assess"} />
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">
                  Proposed findings <span className="font-normal text-slate-500">({findings.length})</span>
                </h2>
                <button className="text-xs text-slate-500 underline" onClick={() => setStep("capture")}>
                  ← edit audit input
                </button>
              </div>
              <FindingsList findings={findings} setFinding={setFinding} assess={assess} themes={themes} />
              <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
                <Button onClick={runPlan} disabled={busy !== null || pending > 0 || openBlocking > 0 || confirmed.length === 0}>
                  Generate franchisee plan →
                </Button>
                <span className="text-xs text-slate-500">
                  {openBlocking > 0
                    ? `${openBlocking} blocking question(s) need an answer first`
                    : pending > 0
                      ? `${pending} finding(s) need your confirm/reject`
                      : `${confirmed.length} confirmed finding(s) go to the franchisee`}
                </span>
                {busy === "plan" && <Spinner label="Writing plan…" />}
              </div>
            </>
          )}

          {step === "report" && plan && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex gap-1 rounded-lg bg-slate-200 p-1 text-sm">
                  {(
                    [
                      ["plan", "Franchisee view"],
                      ["trail", "Evidence & audit trail"],
                    ] as const
                  ).map(([k, l]) => (
                    <button key={k} onClick={() => setReportTab(k)} className={`rounded-md px-3 py-1 ${reportTab === k ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
                      {l}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => window.print()}>
                    Print / PDF
                  </Button>
                  <Button variant="secondary" onClick={exportJson}>
                    Export audit JSON
                  </Button>
                </div>
              </div>
              {reportTab === "plan" ? (
                <PlanView plan={plan} rubric={rubric} visitDate={visitDate} consultant={consultant} />
              ) : (
                <TrailView trail={trail} log={log} findings={findings} assess={assess} />
              )}
            </>
          )}
        </div>

        <aside className="space-y-4 print:hidden">
          <ReviewsPanel data={reviews} loading={reviewsLoading} rubric={rubric} onRetry={() => {
              setReviewsLoading(true);
              loadReviews();
            }} />
          <Card className="text-xs text-slate-600">
            <h2 className="mb-1 text-sm font-semibold text-slate-900">How this assistant decides</h2>
            <ul className="list-disc space-y-1 pl-4">
              <li>Every finding must quote your input verbatim. Code checks the quotes and discards anything ungrounded.</li>
              <li>Vague notes become questions, not findings.</li>
              <li>Critical/high severity or low confidence → you must confirm. Others are pre-accepted, and you can still reject them.</li>
              <li>Deadlines come from brand severity policy, not the AI.</li>
              <li>Reviews are shown as context and never change a finding.</li>
            </ul>
            <p className="mt-2 text-slate-400">
              Session AI cost so far: ${totalCost.toFixed(4)} · Standards: {rubric.rubric_id}@{rubric.version} (sample)
            </p>
          </Card>
        </aside>
      </main>
    </div>
  );
}
