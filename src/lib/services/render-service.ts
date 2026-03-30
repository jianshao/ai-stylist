import { env } from "@/lib/env";
import { buildOutfitRenderPrompt } from "@/lib/prompts";
import { extractMessageContent, openrouterChatCompletions } from "@/lib/openrouter/client";
import type { RenderPreviewRequest, RenderPreviewResponse } from "@/lib/types";

const IMAGE_MODEL_FALLBACKS = [
  "google/gemini-3.1-flash-image-preview",
  "google/gemini-3-pro-image-preview",
  "google/gemini-2.5-flash-image-preview",
];

function parseDataUri(uri: string): { mime: string; base64: string } | null {
  if (uri.startsWith("data:") === false) {
    return null;
  }

  const comma = uri.indexOf(",");
  if (comma < 0) {
    return null;
  }

  const header = uri.slice(0, comma);
  const base64 = uri.slice(comma + 1);
  const mime = header.replace("data:", "").replace(";base64", "") || "image/png";

  return { mime, base64 };
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      resolve(value);
    };
    reader.onerror = () => reject(new Error("Read image blob failed"));
    reader.readAsDataURL(blob);
  });
}

function isEndpointUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const msg = error.message;
  return msg.includes("OpenRouter error: 404") || msg.includes("No endpoints found for");
}

function buildModelCandidates(primary: string): string[] {
  const merged = [primary, ...IMAGE_MODEL_FALLBACKS];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const model of merged) {
    if (seen.has(model)) {
      continue;
    }
    seen.add(model);
    out.push(model);
  }

  return out;
}

async function toDataUriFromUrl(url: string): Promise<string> {
  const res = await fetch(url, { cache: "no-store" });
  if (res.ok === false) {
    throw new Error("Fetch image failed: " + String(res.status));
  }

  const blob = await res.blob();
  return blobToDataUri(blob);
}

async function callImageModelWithFallback(payload: {
  content: Array<Record<string, unknown>>;
}): Promise<{ model: string; result: Record<string, unknown> }> {
  const candidates = buildModelCandidates(env.imageModel);
  let lastError: unknown = null;

  for (const model of candidates) {
    try {
      const result = await openrouterChatCompletions({
        model,
        messages: [{ role: "user", content: payload.content }],
        modalities: ["text", "image"],
        stream: false,
      });
      return { model, result };
    } catch (error) {
      lastError = error;
      if (isEndpointUnavailableError(error)) {
        continue;
      }
      throw error;
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }
  throw new Error("Image generation failed");
}

export async function renderOutfitDirect(
  payload: RenderPreviewRequest,
): Promise<RenderPreviewResponse> {
  const prompt = buildOutfitRenderPrompt(payload);

  const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];

  for (const url of payload.item_image_urls.slice(0, 8)) {
    try {
      const dataUri = await toDataUriFromUrl(url);
      content.push({ type: "image_url", image_url: { url: dataUri } });
    } catch {
      // ignore invalid item image
    }
  }

  const called = await callImageModelWithFallback({ content });
  const usedModel = called.model;
  const result = called.result;

  const choices = Array.isArray(result.choices) ? result.choices : [];
  const firstChoice = choices[0] as { message?: unknown } | undefined;
  const message =
    firstChoice && typeof firstChoice.message === "object"
      ? (firstChoice.message as Record<string, unknown>)
      : undefined;

  const messageContent = message?.content;
  let dataUrl: string | undefined;

  if (Array.isArray(messageContent)) {
    for (const part of messageContent) {
      if (part && typeof part === "object") {
        const imageUrl = (part as { image_url?: unknown }).image_url;
        if (imageUrl && typeof imageUrl === "object") {
          const url = (imageUrl as { url?: unknown }).url;
          if (typeof url === "string" && url.startsWith("data:")) {
            dataUrl = url;
            break;
          }
        }
      }
    }
  }

  if (dataUrl === undefined && message && Array.isArray((message as { images?: unknown }).images)) {
    const images = (message as { images?: unknown }).images as Array<Record<string, unknown>>;
    for (const image of images) {
      const base64 = image.image_base64;
      if (typeof base64 === "string") {
        const mime = typeof image.mime_type === "string" ? image.mime_type : "image/png";
        dataUrl = "data:" + mime + ";base64," + base64;
        break;
      }
    }
  }

  const parsed = dataUrl ? parseDataUri(dataUrl) : null;

  return {
    model: usedModel,
    prompt,
    image_base64: parsed?.base64,
    mime_type: parsed?.mime,
    data_url: dataUrl,
    text: extractMessageContent(result),
  };
}
