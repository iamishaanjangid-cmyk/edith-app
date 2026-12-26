import { corsHeaders } from "../_shared/cors.ts";

const CHAT_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";
const IMAGE_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent";

const SYSTEM_PROMPT =
  "You are Nova, a helpful, friendly AI assistant. " +
  "Always reply in the same language the user writes in. " +
  "If the user asks you to generate, draw, or create an image, respond with " +
  "the single token [IMAGE_REQUEST] on its own line, then nothing else.";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per attachment
const ALLOWED_IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const ALLOWED_DOC_MIMES = ["application/pdf", "text/plain", "text/markdown", "text/csv"];
const ALLOWED_MIMES = new Set([...ALLOWED_IMAGE_MIMES, ...ALLOWED_DOC_MIMES]);

interface Attachment {
  name: string;
  mime: string;
  data: string; // base64
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validateAttachments(raw: unknown): Attachment[] | string {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return "attachments must be an array";
  const out: Attachment[] = [];
  for (const a of raw) {
    if (!a || typeof a !== "object") return "invalid attachment";
    const { name, mime, data } = a as Record<string, unknown>;
    if (typeof name !== "string" || typeof mime !== "string" || typeof data !== "string") {
      return "invalid attachment fields";
    }
    if (!ALLOWED_MIMES.has(mime)) return `unsupported file type: ${mime}`;
    const approxBytes = Math.ceil((data.length * 3) / 4);
    if (approxBytes > MAX_FILE_BYTES) return `${name} is too large (max 5 MB)`;
    out.push({ name, mime, data });
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return json({ error: "GEMINI_API_KEY is not configured" }, 500);
    }

    const body = await req.json();
    const messages = body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return json({ error: "messages array is required" }, 400);
    }

    const last = messages[messages.length - 1];
    if (
      !last ||
      last.role !== "user" ||
      typeof last.content !== "string" ||
      last.content.trim() === ""
    ) {
      return json({ error: "the last message must be a user message" }, 400);
    }

    const validated = validateAttachments(last.attachments);
    if (typeof validated === "string") {
      return json({ error: validated }, 400);
    }

    const historyParts: Array<{ role: string; parts: unknown[] }> = [];
    for (const m of messages.slice(0, -1)) {
      if (
        !m ||
        (m.role !== "user" && m.role !== "assistant") ||
        typeof m.content !== "string" ||
        m.content.trim() === ""
      ) {
        return json({ error: "invalid message shape" }, 400);
      }
      historyParts.push({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      });
    }

    const finalParts: unknown[] = [{ text: last.content }];
    for (const a of validated) {
      finalParts.push({
        inlineData: { mimeType: a.mime, data: a.data },
      });
    }

    const contents = [...historyParts, { role: "user", parts: finalParts }];

    // Image generation: user asked for an image and attached no files.
    const wantsImage =
      validated.length === 0 && /\[IMAGE_REQUEST\]/i.test(last.content) === false &&
      /\b(generate|draw|create|make)\b.*\b(image|picture|photo|illustration|art)\b/i.test(last.content) ||
      /^\s*\/image\s+/i.test(last.content);

    if (wantsImage) {
      const imgRes = await fetch(`${IMAGE_ENDPOINT}?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: last.content }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      });

      if (imgRes.ok) {
        const imgData = await imgRes.json();
        const parts = imgData?.candidates?.[0]?.content?.parts ?? [];
        const inline = parts.find((p: { inlineData?: unknown }) => p.inlineData);
        if (inline?.inlineData?.data) {
          return json({
            reply:
              inline?.text?.trim?.() ||
              "Here is the image I generated for you.",
            image: {
              mime: inline.inlineData.mimeType ?? "image/png",
              data: inline.inlineData.data,
            },
          });
        }
        // fall through to text model if the image model returned nothing usable
      } else {
        console.error("Image API error:", await imgRes.text());
        return json(
          { error: "Image generation is not available right now" },
          502
        );
      }
    }

    const res = await fetch(`${CHAT_ENDPOINT}?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents,
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      }),
    });

    if (!res.ok) {
      console.error("Gemini API error:", await res.text());
      return json({ error: "AI provider request failed" }, 502);
    }

    const data = await res.json();
    const reply: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? "")
      .join("");

    if (!reply) {
      return json({ error: "Empty reply from AI provider" }, 502);
    }

    return json({ reply });
  } catch (err) {
    console.error("chat function error:", err);
    return json({ error: "Something went wrong" }, 500);
  }
});
