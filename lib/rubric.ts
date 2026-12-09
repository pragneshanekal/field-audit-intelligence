import rubricJson from "@/config/rubrics/wolf-creek-golf.json";
import type { Severity } from "./schemas";

export type Standard = { id: string; text: string; severity_hint: Severity };
export type Category = { id: string; name: string; standards: Standard[] };
export type Rubric = {
  rubric_id: string;
  version: string;
  brand: string;
  location: { name: string; address: string; places_query: string };
  disclaimer: string;
  severity_policy: Record<
    Severity,
    { definition: string; deadline_days: number; always_requires_human_review: boolean }
  >;
  categories: Category[];
};

/**
 * Multi-tenant seam: in production this would be `getRubric(brandId, locationId)`
 * backed by a standards store. Prompts never hard-code brand standards — they are
 * injected from this config, so onboarding a new brand is a data change, not a prompt change.
 */
export function getRubric(): Rubric {
  return rubricJson as Rubric;
}

export function standardIndex(rubric: Rubric) {
  const map = new Map<string, Standard & { category_id: string; category_name: string }>();
  for (const c of rubric.categories) {
    for (const s of c.standards) map.set(s.id, { ...s, category_id: c.id, category_name: c.name });
  }
  return map;
}

/** Rubric rendered as compact text for prompts (stable ordering → cache-friendly). */
export function rubricForPrompt(rubric: Rubric): string {
  const sev = (Object.keys(rubric.severity_policy) as Severity[])
    .map((k) => `- ${k}: ${rubric.severity_policy[k].definition}`)
    .join("\n");
  const cats = rubric.categories
    .map(
      (c) =>
        `## ${c.name} (category_id: ${c.id})\n` +
        c.standards.map((s) => `- ${s.id}: ${s.text} [typical severity if breached: ${s.severity_hint}]`).join("\n"),
    )
    .join("\n\n");
  return `Brand: ${rubric.brand}\nRubric version: ${rubric.version}\n\n# Severity definitions\n${sev}\n\n# Standards\n${cats}`;
}
