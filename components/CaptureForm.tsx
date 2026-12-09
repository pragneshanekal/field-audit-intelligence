"use client";

import { useState } from "react";
import type { Rubric } from "@/lib/rubric";
import type { AuditInput, ChecklistStatus } from "@/lib/schemas";
import type { TrailEntry } from "@/lib/types";
import { Button, Card, Chip, Spinner } from "./ui";

export type ChecklistState = Record<string, { status: ChecklistStatus; note: string }>;
export type Photo = AuditInput["photo_observations"][number];

const STATUS_LABEL: Record<ChecklistStatus, string> = { pass: "Pass", fail: "Fail", unsure: "Unsure", not_observed: "N/O" };
const STATUS_ACTIVE: Record<ChecklistStatus, string> = {
  pass: "bg-emerald-700 text-white",
  fail: "bg-red-600 text-white",
  unsure: "bg-amber-400 text-amber-950",
  not_observed: "bg-slate-500 text-white",
};

export function CaptureForm(props: {
  rubric: Rubric;
  checklist: ChecklistState;
  setChecklist: (c: ChecklistState) => void;
  notes: string;
  setNotes: (s: string) => void;
  photos: Photo[];
  setPhotos: (p: Photo[]) => void;
  onTrail: (t: TrailEntry) => void;
}) {
  const { rubric, checklist, setChecklist } = props;
  const touched = Object.values(checklist).filter((c) => c.status !== "not_observed").length;
  const total = rubric.categories.reduce((n, c) => n + c.standards.length, 0);

  const set = (id: string, patch: Partial<{ status: ChecklistStatus; note: string }>) =>
    setChecklist({ ...checklist, [id]: { ...checklist[id], ...patch } });

  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-semibold">Brand standards checklist</h2>
          <span className="text-xs text-slate-500">
            {touched}/{total} observed · N/O = not observed
          </span>
        </div>
        <div className="space-y-5">
          {rubric.categories.map((cat) => (
            <div key={cat.id}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{cat.name}</h3>
              <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
                {cat.standards.map((s) => {
                  const st = checklist[s.id];
                  return (
                    <li key={s.id} className="p-2.5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <p className="text-sm text-slate-800">
                          <span className="mr-1.5 font-mono text-xs text-slate-400">{s.id}</span>
                          {s.text}
                        </p>
                        <div className="flex shrink-0 overflow-hidden rounded-md ring-1 ring-slate-300" role="radiogroup" aria-label={`${s.id} status`}>
                          {(Object.keys(STATUS_LABEL) as ChecklistStatus[]).map((k) => (
                            <button
                              key={k}
                              role="radio"
                              aria-checked={st.status === k}
                              onClick={() => set(s.id, { status: k })}
                              className={`px-2.5 py-1 text-xs font-medium ${st.status === k ? STATUS_ACTIVE[k] : "bg-white text-slate-600 hover:bg-slate-50"}`}
                            >
                              {STATUS_LABEL[k]}
                            </button>
                          ))}
                        </div>
                      </div>
                      {(st.status !== "not_observed" || st.note) && (
                        <input
                          value={st.note}
                          onChange={(e) => set(s.id, { note: e.target.value })}
                          placeholder={st.status === "fail" ? "What did you see, where, and how much?" : "Optional note"}
                          className="mt-2 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm focus:border-emerald-600 focus:outline-none"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Free-text visit notes</h2>
        <p className="mb-2 text-xs text-slate-500">Write the way you normally would. The assistant asks if something is too vague to act on.</p>
        <textarea
          value={props.notes}
          onChange={(e) => props.setNotes(e.target.value)}
          rows={5}
          className="w-full rounded-md border border-slate-200 p-2.5 text-sm focus:border-emerald-600 focus:outline-none"
          placeholder="e.g. Men's room floor looked a little dirty…"
        />
      </Card>

      <PhotoSection photos={props.photos} setPhotos={props.setPhotos} onTrail={props.onTrail} />
    </div>
  );
}

function PhotoSection({ photos, setPhotos, onTrail }: { photos: Photo[]; setPhotos: (p: Photo[]) => void; onTrail: (t: TrailEntry) => void }) {
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ text: string; issues: string[]; unknown: string[]; preview: string } | null>(null);
  const nextId = () => `P${photos.length + 1}`;

  async function onFile(file: File) {
    setErr(null);
    setBusy(true);
    try {
      const { data, preview } = await downscale(file);
      const res = await fetch("/api/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_type: "image/jpeg", data, hint }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Photo analysis failed");
      onTrail(json.trail);
      setDraft({ text: json.observation, issues: json.visible_issues, unknown: json.cannot_determine, preview });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Photo analysis failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">Photo evidence</h2>
      <p className="mb-3 text-xs text-slate-500">
        Type a description, or upload a photo and the AI drafts a neutral description. A draft only counts as evidence after you edit and confirm it.
      </p>

      {photos.length > 0 && (
        <ul className="mb-3 space-y-2">
          {photos.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-sm ring-1 ring-slate-200">
              <div>
                <span className="mr-1.5 font-mono text-xs text-slate-400">{p.id}</span>
                {p.text}
                <div className="mt-1">
                  <Chip tone={p.origin === "vision_draft_confirmed" ? "violet" : "slate"}>
                    {p.origin === "vision_draft_confirmed" ? "AI draft · consultant-confirmed" : "Consultant description"}
                  </Chip>
                </div>
              </div>
              <button className="text-xs text-slate-500 underline" onClick={() => setPhotos(photos.filter((x) => x.id !== p.id))}>
                remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {draft ? (
        <div className="space-y-2 rounded-lg p-3 ring-2 ring-violet-200">
          <div className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={draft.preview} alt="Uploaded" className="h-24 w-24 rounded object-cover" />
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-violet-800">AI draft: review before confirming</p>
              {draft.issues.length > 0 && <p className="mt-1">Possible things to check: {draft.issues.join("; ")}</p>}
              {draft.unknown.length > 0 && <p className="mt-1">Can&apos;t tell from the photo: {draft.unknown.join("; ")}</p>}
            </div>
          </div>
          <textarea
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            rows={3}
            className="w-full rounded-md border border-slate-200 p-2 text-sm"
          />
          <div className="flex gap-2">
            <Button
              onClick={() => {
                setPhotos([...photos, { id: nextId(), text: draft.text, origin: "vision_draft_confirmed" }]);
                setDraft(null);
              }}
            >
              Confirm as {nextId()}
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Discard
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <textarea
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              rows={3}
              placeholder="Describe what the photo shows (stand-in for a photo)…"
              className="w-full rounded-md border border-slate-200 p-2 text-sm"
            />
            <Button
              variant="secondary"
              disabled={!typed.trim()}
              onClick={() => {
                setPhotos([...photos, { id: nextId(), text: typed.trim(), origin: "consultant_description" }]);
                setTyped("");
              }}
            >
              Add description
            </Button>
          </div>
          <div className="space-y-2">
            <input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Where was this taken? (optional)" className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm" />
            <label className="flex cursor-pointer items-center justify-center rounded-md border-2 border-dashed border-slate-300 p-3 text-sm text-slate-600 hover:bg-slate-50">
              {busy ? <Spinner label="Drafting description…" /> : "Upload photo → AI draft"}
              <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            </label>
            {err && <p className="text-xs text-red-700">{err}</p>}
          </div>
        </div>
      )}
    </Card>
  );
}

/** Resize client-side to keep uploads small (≤1280px JPEG) and token cost predictable. */
async function downscale(file: File): Promise<{ data: string; preview: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Could not read image"));
      i.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/jpeg", 0.82);
    return { data: preview.split(",")[1], preview };
  } finally {
    URL.revokeObjectURL(url);
  }
}
