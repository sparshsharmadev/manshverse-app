import { getApiAuthHeaders } from "./supabaseAuth";

export const API_ENDPOINT = "https://www.manshverse.site/api/chat";
export const BACKUP_API_ENDPOINT = "https://manshverse.vercel.app/api/chat";

export interface ChatPayload {
  model: string;
  messages: { role: string; content: any }[];
  stream?: boolean;
}

async function fetchWithFallback(payload: ChatPayload, authHeaders: Record<string, string>, signal?: AbortSignal) {
  const init: RequestInit = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
    },
    body: JSON.stringify(payload),
    signal,
  };

  try {
    return await fetch(API_ENDPOINT, init);
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    return await fetch(BACKUP_API_ENDPOINT, init);
  }
}

function parseSseText(raw: string): string {
  let full = "";
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) continue;
    const dataStr = trimmed.slice(5).trim();
    if (!dataStr || dataStr === "[DONE]") continue;
    try {
      const parsed = JSON.parse(dataStr);
      const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content ?? parsed?.content ?? "";
      if (delta) full += delta;
    } catch {
      // Ignore partial/malformed SSE frames
    }
  }
  return full;
}

export interface StreamChatOptions {
  model: string;
  messages: { role: string; content: any }[];
  onToken?: (accumulatedText: string) => void;
  signal?: AbortSignal;
}

export async function sendStreamingChat({
  model,
  messages,
  onToken,
  signal,
}: StreamChatOptions): Promise<{ content: string; resolvedModel: string }> {
  const authHeaders = await getApiAuthHeaders();
  const response = await fetchWithFallback({ model, messages, stream: true }, authHeaders, signal);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const errMsg = errorData?.error?.message || `Request failed with status ${response.status}`;
    throw new Error(errMsg);
  }

  const resolvedModel = response.headers.get("X-Manshverse-Model") || model;
  const contentType = (response.headers.get("content-type") || "").toLowerCase();

  // Incremental streaming path when ReadableStream is supported
  if (contentType.includes("text/event-stream") && response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let accumulated = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(dataStr);
          const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content ?? parsed?.content ?? "";
          if (delta) {
            accumulated += delta;
            onToken?.(accumulated);
          }
        } catch {
          // Wait for remaining chunk if split across frames
        }
      }
    }

    if (buffer.trim()) {
      const tail = parseSseText(buffer);
      if (tail) {
        accumulated += tail;
        onToken?.(accumulated);
      }
    }

    return {
      content: accumulated || "No response returned from model.",
      resolvedModel,
    };
  }

  // Fallback for RN Android runtimes that buffer SSE or return standard JSON
  const rawText = await response.text();
  if (contentType.includes("text/event-stream") || rawText.trimStart().startsWith("data:")) {
    const parsed = parseSseText(rawText);
    return {
      content: parsed || "No response returned from model.",
      resolvedModel,
    };
  }

  const resData = JSON.parse(rawText);
  const content = resData?.choices?.[0]?.message?.content || resData?.content || "No response returned from model.";
  return { content, resolvedModel };
}

export async function sendSingleChat(
  model: string,
  messages: { role: string; content: any }[],
  signal?: AbortSignal
): Promise<string> {
  const authHeaders = await getApiAuthHeaders();
  const response = await fetchWithFallback({ model, messages, stream: false }, authHeaders, signal);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData?.error?.message || `Failed to get response (${response.status})`);
  }

  const data = await response.json();
  return data?.choices?.[0]?.message?.content || data?.content || "";
}
