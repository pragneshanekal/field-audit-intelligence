import { getRubric } from "@/lib/rubric";
import { getPlaceSnapshot, PlacesError, type PlaceReview } from "@/lib/places";
import { callStructured, LLMError, MODELS, type CallMeta } from "@/lib/anthropic";
import { ReviewThemesLLM } from "@/lib/schemas";
import { rateLimit } from "@/lib/ratelimit";
import { REVIEWS_PROMPT_VERSION, reviewThemesSystemPrompt } from "@/prompts/reviews";

export const maxDuration = 45;

const WINDOW_DAYS = 90;

// Theme analysis is cached per review set so repeat audits don't re-spend tokens.
const themeCache = new Map<string, { data: ReviewThemesLLM; meta: CallMeta }>();

export async function GET(req: Request) {
  const limited = rateLimit(req, "reviews");
  if (limited) return limited;

  const rubric = getRubric();
  try {
    const place = await getPlaceSnapshot(rubric.location.places_query);
    const cutoff = Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000;
    const inWindow = place.reviews.filter((r) => Date.parse(r.publish_time) >= cutoff);
    const outside = place.reviews.filter((r) => Date.parse(r.publish_time) < cutoff);

    let analysis: { data: ReviewThemesLLM; meta: CallMeta } | null = null;
    if (inWindow.length > 0) {
      const cacheKey = inWindow.map((r) => `${r.publish_time}|${r.rating}`).join(",");
      analysis = themeCache.get(cacheKey) ?? null;
      if (!analysis) {
        analysis = await callStructured({
          model: MODELS.fast,
          promptVersion: REVIEWS_PROMPT_VERSION,
          system: reviewThemesSystemPrompt(rubric.categories.map((c) => `- ${c.id}: ${c.name}`).join("\n")),
          content: reviewsForPrompt(inWindow),
          schema: ReviewThemesLLM,
          effort: "low",
          maxTokens: 4000,
        });
        themeCache.set(cacheKey, analysis);
      }
    }

    const sentiment = new Map(analysis?.data.per_review.map((p) => [p.review_id, p.sentiment]) ?? []);
    // Negative = low star rating OR model-classified negative/mixed text (catches "4 stars but…").
    const withSentiment = inWindow.map((r) => ({
      ...r,
      sentiment: sentiment.get(r.id) ?? (r.rating <= 2 ? "negative" : r.rating === 3 ? "mixed" : "positive"),
      is_negative: r.rating <= 3 || ["negative", "mixed"].includes(sentiment.get(r.id) ?? ""),
    }));
    const validIds = new Set(inWindow.map((r) => r.id));
    const validCats = new Set([...rubric.categories.map((c) => c.id), "none"]);

    return Response.json({
      status: "ok",
      place: { ...place, reviews: undefined },
      window_days: WINDOW_DAYS,
      api_review_cap: 5,
      reviews_returned: place.reviews.length,
      in_window: withSentiment,
      outside_window: outside,
      themes: (analysis?.data.themes ?? [])
        .map((t) => ({
          ...t,
          review_ids: t.review_ids.filter((id) => validIds.has(id)),
          category_id: validCats.has(t.category_id) ? t.category_id : "none",
        }))
        .filter((t) => t.review_ids.length > 0),
      trail: analysis ? { step: "review_themes", at: new Date().toISOString(), ...analysis.meta } : null,
    });
  } catch (e) {
    if (e instanceof PlacesError) {
      return Response.json({ status: "unavailable", error: e.message }, { status: e.status === 503 ? 200 : e.status });
    }
    const err = e instanceof LLMError ? e : new LLMError("Unexpected error.");
    return Response.json({ status: "error", error: err.message }, { status: err.status });
  }
}

function reviewsForPrompt(reviews: PlaceReview[]) {
  return (
    "<reviews>\n" +
    reviews
      .map((r) => `<review id="${r.id}" stars="${r.rating}" published="${r.publish_time.slice(0, 10)}">\n${r.text || "(no text)"}\n</review>`)
      .join("\n") +
    "\n</reviews>"
  );
}
