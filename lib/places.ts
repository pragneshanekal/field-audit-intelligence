/**
 * Google Places API (New) client.
 * Constraint: Place Details returns at most 5 reviews, chosen by Google's relevance
 * ordering (not strictly newest). We surface that limitation in the UI rather than hide it.
 */
const BASE = "https://places.googleapis.com/v1";
const DAY = 24 * 60 * 60;

export type PlaceReview = {
  id: string;
  rating: number;
  text: string;
  publish_time: string;
  relative_time: string;
  author: string;
  author_uri: string | null;
  maps_uri: string | null;
};

export type PlaceSnapshot = {
  place_id: string;
  name: string;
  address: string;
  rating: number | null;
  total_ratings: number | null;
  maps_uri: string | null;
  reviews: PlaceReview[];
  fetched_at: string;
};

function key() {
  const k = process.env.GOOGLE_PLACES_API_KEY;
  if (!k) throw new PlacesError("Google Places API key is not configured.", 503);
  return k;
}

export class PlacesError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

async function resolvePlaceId(query: string): Promise<string> {
  if (process.env.GOOGLE_PLACE_ID) return process.env.GOOGLE_PLACE_ID;
  const res = await fetch(`${BASE}/places:searchText`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key(),
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress",
    },
    body: JSON.stringify({ textQuery: query, maxResultCount: 1 }),
    next: { revalidate: 7 * DAY }, // place_id is stable; resolve rarely
  });
  if (!res.ok) throw new PlacesError(`Places text search failed (${res.status}).`);
  const json = (await res.json()) as { places?: { id: string }[] };
  const id = json.places?.[0]?.id;
  if (!id) throw new PlacesError("Location not found on Google Maps.", 404);
  return id;
}

type RawReview = {
  name: string;
  rating: number;
  text?: { text: string };
  originalText?: { text: string };
  publishTime: string;
  relativePublishTimeDescription: string;
  authorAttribution?: { displayName?: string; uri?: string };
  googleMapsUri?: string;
};

export async function getPlaceSnapshot(query: string): Promise<PlaceSnapshot> {
  const placeId = await resolvePlaceId(query);
  const res = await fetch(`${BASE}/places/${encodeURIComponent(placeId)}`, {
    headers: {
      "X-Goog-Api-Key": key(),
      "X-Goog-FieldMask": "id,displayName,formattedAddress,rating,userRatingCount,googleMapsUri,reviews",
    },
    next: { revalidate: DAY }, // reviews change slowly; one call/day per location keeps cost ~flat
  });
  if (!res.ok) throw new PlacesError(`Place details failed (${res.status}).`);
  const p = (await res.json()) as {
    id: string;
    displayName?: { text: string };
    formattedAddress?: string;
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    reviews?: RawReview[];
  };
  return {
    place_id: p.id,
    name: p.displayName?.text ?? "",
    address: p.formattedAddress ?? "",
    rating: p.rating ?? null,
    total_ratings: p.userRatingCount ?? null,
    maps_uri: p.googleMapsUri ?? null,
    fetched_at: new Date().toISOString(),
    reviews: (p.reviews ?? []).map((r, i) => ({
      id: `R${i + 1}`,
      rating: r.rating,
      text: r.originalText?.text ?? r.text?.text ?? "",
      publish_time: r.publishTime,
      relative_time: r.relativePublishTimeDescription,
      author: r.authorAttribution?.displayName ?? "Google user",
      author_uri: r.authorAttribution?.uri ?? null,
      maps_uri: r.googleMapsUri ?? null,
    })),
  };
}
