import { z } from "zod/v4";
import { VisionLLM } from "@/lib/schemas";
import { callStructured, LLMError, MODELS } from "@/lib/anthropic";
import { rateLimit } from "@/lib/ratelimit";
import { VISION_PROMPT_VERSION, VISION_SYSTEM_PROMPT } from "@/prompts/vision";

export const maxDuration = 45;

const VisionRequest = z.object({
  media_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  data: z.string().max(3_500_000), // base64; client downsizes to ≤1280px JPEG first
  hint: z.string().max(300),
});

export async function POST(req: Request) {
  const limited = rateLimit(req, "vision");
  if (limited) return limited;
  const parsed = VisionRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid image upload (JPEG/PNG/WebP, under ~2.5MB)." }, { status: 400 });
  const { media_type, data, hint } = parsed.data;

  try {
    const res = await callStructured({
      model: MODELS.reasoning,
      promptVersion: VISION_PROMPT_VERSION,
      system: VISION_SYSTEM_PROMPT,
      content: [
        { type: "image", source: { type: "base64", media_type, data } },
        { type: "text", text: `Consultant's context for this photo: ${hint || "(none given)"}\nDescribe the photo.` },
      ],
      schema: VisionLLM,
      effort: "low",
      maxTokens: 4000,
    });
    return Response.json({ ...res.data, trail: { step: "photo_draft", at: new Date().toISOString(), ...res.meta } });
  } catch (e) {
    const err = e instanceof LLMError ? e : new LLMError("Unexpected error.");
    return Response.json({ error: err.message }, { status: err.status });
  }
}
