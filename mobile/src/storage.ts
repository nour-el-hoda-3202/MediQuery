import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Conversation } from "./types";

const KEY = "mediquery.conversations.v1";
const API_KEY = "mediquery.apiUrl";

export async function loadConversations(): Promise<Conversation[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]");
  } catch {
    return [];
  }
}

export function saveConversations(convs: Conversation[]) {
  const clean = convs.map((c) => ({ ...c, messages: c.messages.map((m) => ({ ...m, streaming: false })) }));
  return AsyncStorage.setItem(KEY, JSON.stringify(clean));
}

export const loadApiUrl = () => AsyncStorage.getItem(API_KEY);
export const saveApiUrl = (url: string) => AsyncStorage.setItem(API_KEY, url);

export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export function newConversation(): Conversation {
  return { id: uid(), title: "Nouvelle conversation", messages: [], updatedAt: Date.now() };
}
