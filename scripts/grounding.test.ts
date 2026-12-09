// Offline check of the deterministic guardrail (no API calls): run with `npx tsx scripts/grounding.test.ts`
import assert from "node:assert/strict";
import { buildSources, groundAndApplyPolicy } from "../lib/grounding";
import { getRubric } from "../lib/rubric";

const rubric = getRubric();
const sources = buildSources({
  visit_date: "2026-12-08",
  consultant: "t",
  checklist: [
    { standard_id: "SAF-01", status: "fail", note: "Extinguisher by the pro shop exit: inspection tag last dated 08/2024." },
    { standard_id: "CRS-02", status: "fail", note: "Bunkers on holes 4 and 11 still had standing water." },
  ],
  general_notes: "Men's room floor in the clubhouse looked a little dirty.",
  photo_observations: [],
  clarifications: [],
});

const base = { severity_rationale: "", confidence: "high" as const, needs_human_judgment: false, human_judgment_reason: "", observation: "" };
const { accepted, rejected } = groundAndApplyPolicy(
  {
    findings: [
      { ...base, standard_id: "SAF-01", title: "Expired extinguisher", severity: "critical", evidence: [{ source_ref: "checklist:SAF-01", quote: "inspection tag last dated 08/2024" }] },
      { ...base, standard_id: "CRS-02", title: "Bunker water", severity: "medium", evidence: [{ source_ref: "checklist:CRS-02", quote: "bunkers on holes 4 and 11 still had standing water" }] },
      { ...base, standard_id: "CLB-02", title: "Fabricated", severity: "medium", evidence: [{ source_ref: "notes", quote: "floor was covered in trash" }] },
      { ...base, standard_id: "CLB-01", title: "Bad ref", severity: "low", evidence: [{ source_ref: "checklist:CLB-01", quote: "dirty" }] },
      { ...base, standard_id: "XYZ-99", title: "Unknown std", severity: "low", evidence: [{ source_ref: "notes", quote: "looked a little dirty" }] },
      { ...base, standard_id: "CRS-02", title: "No evidence", severity: "low", evidence: [] },
    ],
    clarifying_questions: [], not_assessed: [], strengths: [],
  },
  sources,
  rubric,
);

assert.equal(accepted.length, 2);
assert.equal(rejected.length, 4);
assert.equal(accepted[0].requires_human_review, true, "critical must require review");
assert.equal(accepted[0].deadline_days, 2, "deadline from policy");
assert.equal(accepted[1].requires_human_review, false, "medium+high confidence auto");
console.log("grounding guard OK:", rejected.map((r) => `${r.title} → ${r.reasons[0]}`));
