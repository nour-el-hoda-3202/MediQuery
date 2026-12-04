import type { Conversation } from "./types";

const KEY = "mediquery.conversations.v1";

export function loadConversations(): Conversation[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function saveConversations(convs: Conversation[]) {
  localStorage.setItem(KEY, JSON.stringify(convs));
}

export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export function newConversation(): Conversation {
  return { id: uid(), title: "Nouvelle conversation", messages: [], updatedAt: Date.now() };
}
