import { fetch } from "expo/fetch";
import Constants from "expo-constants";
import { Platform } from "react-native";
import type { Category, ChatMessage, StreamEvent } from "./types";

/** Détermine l'URL par défaut de l'API FastAPI. */
export function defaultApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  // En développement, on réutilise l'IP de la machine qui sert le bundle Expo
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) return `http://${hostUri.split(":")[0]}:8000`;
  return Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://localhost:8000";
}

export async function fetchCategories(apiUrl: string): Promise<Category[]> {
  const r = await fetch(`${apiUrl}/api/categories`);
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return (await r.json()) as Category[];
}

export async function fetchHealth(apiUrl: string): Promise<{ llm_configured: boolean }> {
  const r = await fetch(`${apiUrl}/api/health`);
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return (await r.json()) as { llm_configured: boolean };
}

/** Envoie une question et lit la réponse NDJSON en streaming (expo/fetch supporte les flux). */
export async function streamChat(
  apiUrl: string,
  params: { message: string; history: ChatMessage[]; category: string | null; topK: number },
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${apiUrl}/api/chat/stream`, {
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
      detail = ((await res.json()) as { detail?: string }).detail ?? detail;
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
