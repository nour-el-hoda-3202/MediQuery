import type { Category, ChatMessage, StreamEvent } from "./types";

export const API_URL = (import.meta.env.VITE_API_URL as string) || "http://localhost:8000";

export async function fetchCategories(): Promise<Category[]> {
  const r = await fetch(`${API_URL}/api/categories`);
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

export async function fetchHealth(): Promise<{ status: string; llm_configured: boolean; indexed_chunks: number }> {
  const r = await fetch(`${API_URL}/api/health`);
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

/** Envoie une question et lit la réponse NDJSON en streaming. */
export async function streamChat(
  params: { message: string; history: ChatMessage[]; category: string | null; topK: number },
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${API_URL}/api/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: params.message,
      history: params.history
        .filter((m) => m.content && !m.error)
        .map((m) => ({ role: m.role, content: m.content })),
      category: params.category,
      top_k: params.topK,
    }),
    signal,
  });
  if (!res.ok || !res.body) {
    let detail = `Erreur serveur (${res.status})`;
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer));
}
