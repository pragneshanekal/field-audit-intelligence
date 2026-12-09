/**
 * Best-effort, in-memory sliding-window limiter (per serverless instance).
 * Good enough to stop casual abuse of a public demo; the hard backstop is the
 * monthly spend cap on the Anthropic and Google Cloud accounts.
 * Production: replace with a shared store (Redis/Upstash) keyed by tenant + user.
 */
const buckets = new Map<string, number[]>();

const LIMITS: Record<string, { max: number; windowMs: number }> = {
  assess: { max: 25, windowMs: 60 * 60 * 1000 },
  plan: { max: 15, windowMs: 60 * 60 * 1000 },
  vision: { max: 15, windowMs: 60 * 60 * 1000 },
  reviews: { max: 30, windowMs: 60 * 60 * 1000 },
};

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

export function rateLimit(req: Request, route: keyof typeof LIMITS): Response | null {
  const { max, windowMs } = LIMITS[route];
  const key = `${route}:${clientIp(req)}`;
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    const retry = Math.ceil((windowMs - (now - hits[0])) / 1000);
    return Response.json(
      { error: `Demo rate limit reached for this feature (${max}/hour). Try again later.` },
      { status: 429, headers: { "Retry-After": String(retry) } },
    );
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) buckets.clear();
  return null;
}
