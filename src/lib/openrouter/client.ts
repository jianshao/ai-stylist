import { env } from "@/lib/env";

type OpenRouterResult = Record<string, unknown>;

export async function openrouterChatCompletions(
  payload: Record<string, unknown>,
): Promise<OpenRouterResult> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${env.openrouterApiKey}`,
    "Content-Type": "application/json",
  };

  if (env.openrouterAppUrl) {
    headers["HTTP-Referer"] = env.openrouterAppUrl;
  }
  if (env.openrouterAppName) {
    headers["X-Title"] = env.openrouterAppName;
  }

  const res = await fetch(`${env.openrouterBaseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const text = await res.text();
  if (res.ok === false) {
    throw new Error(`OpenRouter error: ${res.status} ${text}`);
  }

  try {
    return JSON.parse(text) as OpenRouterResult;
  } catch {
    return {};
  }
}

export function extractMessageContent(result: OpenRouterResult): string {
  const choices = Array.isArray(result.choices) ? result.choices : [];
  const first = choices[0];

  if (first && typeof first === "object") {
    const message = (first as { message?: unknown }).message;
    if (message && typeof message === "object") {
      const content = (message as { content?: unknown }).content;
      if (typeof content === "string") {
        return content;
      }

      if (Array.isArray(content)) {
        return content
          .map((part) => {
            if (part && typeof part === "object") {
              const text = (part as { text?: unknown }).text;
              return typeof text === "string" ? text : "";
            }
            return "";
          })
          .filter((x) => x.length > 0)
          .join("\n");
      }
    }
  }

  return "";
}

export function safeJsonParse(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(raw.slice(start, end + 1));
        if (parsed && typeof parsed === "object") {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return {};
      }
    }
    return {};
  }
}

export function stripMarkdownCodeFence(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```") === false) {
    return trimmed;
  }

  const lines = trimmed.split("\n");
  if (lines.length < 2) {
    return trimmed;
  }

  const inner = lines.slice(1, lines.length - 1).join("\n");
  return inner.trim();
}
