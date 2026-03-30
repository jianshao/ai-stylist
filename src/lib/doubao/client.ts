import { env } from "@/lib/env";

type DoubaoResult = Record<string, unknown>;

function buildHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${env.doubaoApiKey}`,
    "Content-Type": "application/json",
  };
}

async function postJson(path: string, payload: Record<string, unknown>): Promise<DoubaoResult> {
  const res = await fetch(`${env.doubaoBaseUrl}${path}`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const text = await res.text();
  if (res.ok === false) {
    throw new Error(`Doubao error: ${res.status} ${text}`);
  }

  try {
    return JSON.parse(text) as DoubaoResult;
  } catch {
    return {};
  }
}

export async function doubaoChatCompletions(
  payload: Record<string, unknown>,
): Promise<DoubaoResult> {
  return postJson("/chat/completions", payload);
}

export async function doubaoImageGenerations(
  payload: Record<string, unknown>,
): Promise<DoubaoResult> {
  return postJson("/images/generations", payload);
}

function buildDataUri(base64: string, mime: string): string {
  return `data:${mime};base64,${base64}`;
}

export function extractDoubaoImageRef(result: DoubaoResult): string | undefined {
  const data = Array.isArray(result.data) ? result.data : [];
  const firstData = data[0] as Record<string, unknown> | undefined;

  if (firstData) {
    const b64 = firstData.b64_json;
    if (typeof b64 === "string" && b64.length > 0) {
      const mime =
        typeof firstData.mime_type === "string" && firstData.mime_type.length > 0
          ? firstData.mime_type
          : "image/png";
      return buildDataUri(b64, mime);
    }

    const image = firstData.image;
    if (typeof image === "string" && image.length > 0) {
      const mime =
        typeof firstData.mime_type === "string" && firstData.mime_type.length > 0
          ? firstData.mime_type
          : "image/png";
      return buildDataUri(image, mime);
    }

    const url = firstData.url;
    if (typeof url === "string" && url.length > 0) {
      return url;
    }
  }

  const choices = Array.isArray(result.choices) ? result.choices : [];
  const firstChoice = choices[0] as { message?: unknown } | undefined;
  const message =
    firstChoice && typeof firstChoice.message === "object"
      ? (firstChoice.message as Record<string, unknown>)
      : undefined;

  const content = message?.content;
  if (Array.isArray(content)) {
    for (const part of content) {
      if (part && typeof part === "object") {
        const imageUrl = (part as { image_url?: unknown }).image_url;
        if (imageUrl && typeof imageUrl === "object") {
          const url = (imageUrl as { url?: unknown }).url;
          if (typeof url === "string" && url.length > 0) {
            return url;
          }
        }
      }
    }
  }

  return undefined;
}
