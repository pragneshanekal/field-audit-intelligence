"use client";

import type { ReviewsResponse } from "@/lib/types";
import type { Rubric } from "@/lib/rubric";
import { Card, Chip, Spinner, Stars } from "./ui";

export function ReviewsPanel({ data, loading, rubric, onRetry }: { data: ReviewsResponse | null; loading: boolean; rubric: Rubric; onRetry: () => void }) {
  const catName = (id: string) => rubric.categories.find((c) => c.id === id)?.name ?? "No audit category";

  return (
    <Card className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Customer signal · Google reviews</h2>
        <p className="mt-0.5 text-xs text-slate-500">Context only. Public reviews never create or upgrade a finding.</p>
      </div>

      {loading && <Spinner label="Pulling recent reviews…" />}

      {!loading && data && data.status !== "ok" && (
        <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Review lookup unavailable: {data.error}{" "}
          <button className="underline" onClick={onRetry}>
            Retry
          </button>
          <p className="mt-1">The audit still works without this. Findings never depend on reviews.</p>
        </div>
      )}

      {!loading && data?.status === "ok" && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {data.place.rating != null && (
              <span className="font-semibold">
                {data.place.rating.toFixed(1)} <Stars n={Math.round(data.place.rating)} />
              </span>
            )}
            <span className="text-xs text-slate-500">{data.place.total_ratings?.toLocaleString()} ratings overall</span>
            {data.place.maps_uri && (
              <a className="text-xs text-sky-700 underline" href={data.place.maps_uri} target="_blank" rel="noreferrer">
                Maps listing
              </a>
            )}
          </div>

          <div className="rounded-lg bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200">
            <strong className="text-slate-800">Sample size warning.</strong> Google&apos;s API returns at most {data.api_review_cap} reviews, chosen by
            relevance rather than strictly the newest. {data.reviews_returned} were returned, and <strong>{data.in_window.length}</strong> fall in the last {data.window_days} days,
            out of {data.place.total_ratings?.toLocaleString() ?? "?"} total. Treat these as anecdotes, not a trend.
          </div>

          {data.themes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recurring complaint themes</h3>
              {data.themes.map((t, i) => (
                <div key={i} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium">{t.theme}</span>
                    <Chip>{t.review_ids.length} review{t.review_ids.length > 1 ? "s" : ""}</Chip>
                    {t.link_strength !== "none" && (
                      <Chip tone={t.link_strength === "plausible" ? "violet" : "slate"} title={t.link_explanation}>
                        {t.link_strength === "plausible" ? "May relate to" : "Weak link to"} {catName(t.category_id)}
                      </Chip>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{t.summary}</p>
                  <p className="mt-1 text-xs italic text-slate-500">{t.link_explanation}</p>
                </div>
              ))}
            </div>
          )}
          {data.in_window.length > 0 && data.themes.length === 0 && (
            <p className="text-xs text-slate-600">No negative themes in the recent reviews.</p>
          )}
          {data.in_window.length === 0 && (
            <p className="text-xs text-slate-600">No reviews from the last {data.window_days} days were returned, so there&apos;s no recent customer signal to cross-reference.</p>
          )}

          <ReviewList title={`Last ${data.window_days} days`} reviews={data.in_window} open />
          {data.outside_window.length > 0 && <ReviewList title={`Older (outside ${data.window_days}-day window, not used)`} reviews={data.outside_window} />}
          <p className="text-[10px] text-slate-400">Reviews from Google Maps · fetched {new Date(data.place.fetched_at).toLocaleString()}</p>
        </>
      )}
    </Card>
  );
}

function ReviewList({ title, reviews, open }: { title: string; reviews: NonNullable<Extract<ReviewsResponse, { status: "ok" }>["in_window"]>; open?: boolean }) {
  if (!reviews.length) return null;
  return (
    <details open={open} className="group">
      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title} ({reviews.length})
      </summary>
      <ul className="mt-2 space-y-2">
        {reviews.map((r) => (
          <li key={r.id} className={`rounded-lg p-2.5 text-xs ring-1 ${r.is_negative ? "bg-red-50/50 ring-red-200" : "ring-slate-200"}`}>
            <div className="flex items-center justify-between gap-2">
              <span>
                <Stars n={r.rating} /> <span className="text-slate-500">· {r.relative_time}</span>
              </span>
              {r.is_negative && <Chip tone="red">{r.sentiment === "mixed" ? "mixed" : "negative"}</Chip>}
            </div>
            <p className="mt-1 line-clamp-5 text-slate-700">{r.text || <em>(rating only, no text)</em>}</p>
            <p className="mt-1 text-slate-400">
              {r.author_uri ? (
                <a href={r.author_uri} target="_blank" rel="noreferrer" className="underline">
                  {r.author}
                </a>
              ) : (
                r.author
              )}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
