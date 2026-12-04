import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import MessageBubble from "./src/components/MessageBubble";
import SheetModal from "./src/components/SheetModal";
import { defaultApiUrl, fetchCategories, fetchHealth, streamChat } from "./src/api";
import { categoryLabel, SUGGESTIONS } from "./src/categories";
import { loadApiUrl, loadConversations, newConversation, saveApiUrl, saveConversations, uid } from "./src/storage";
import { colors } from "./src/theme";
import type { Category, ChatMessage, Conversation } from "./src/types";

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ChatScreen />
    </SafeAreaProvider>
  );
}

function ChatScreen() {
  const [conversations, setConversations] = useState<Conversation[]>([newConversation()]);
  const [activeId, setActiveId] = useState(conversations[0].id);
  const [ready, setReady] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [apiUrl, setApiUrl] = useState(defaultApiUrl());
  const [apiDraft, setApiDraft] = useState(apiUrl);
  const [status, setStatus] = useState<"ok" | "offline" | "nokey">("ok");
  const [modal, setModal] = useState<"history" | "category" | "settings" | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];

  // Chargement initial : historique + URL de l'API
  useEffect(() => {
    (async () => {
      const [saved, url] = await Promise.all([loadConversations(), loadApiUrl()]);
      if (saved.length) {
        setConversations(saved);
        setActiveId(saved[0].id);
      }
      if (url) {
        setApiUrl(url);
        setApiDraft(url);
      }
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) saveConversations(conversations);
  }, [conversations, ready]);

  const checkServer = useCallback(() => {
    fetchHealth(apiUrl)
      .then((h) => setStatus(h.llm_configured ? "ok" : "nokey"))
      .catch(() => setStatus("offline"));
    fetchCategories(apiUrl).then(setCategories).catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    if (ready) checkServer();
  }, [ready, checkServer]);

  const updateMessage = (convId: string, msgId: string, fn: (m: ChatMessage) => ChatMessage) =>
    setConversations((cs) =>
      cs.map((c) => (c.id === convId ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? fn(m) : m)) } : c)),
    );

  async function send(text: string) {
    const message = text.trim();
    if (!message || loading) return;
    const convId = active.id;
    const history = active.messages;
    const userMsg: ChatMessage = { id: uid(), role: "user", content: message };
    const botMsg: ChatMessage = { id: uid(), role: "assistant", content: "", streaming: true };

    setConversations((cs) =>
      cs.map((c) =>
        c.id === convId
          ? {
              ...c,
              title: c.messages.length ? c.title : message.slice(0, 50),
              messages: [...c.messages, userMsg, botMsg],
              updatedAt: Date.now(),
            }
          : c,
      ),
    );
    setInput("");
    setLoading(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      await streamChat(
        apiUrl,
        { message, history, category, topK: 5 },
        (e) => {
          if (e.type === "sources") updateMessage(convId, botMsg.id, (m) => ({ ...m, sources: e.sources }));
          else if (e.type === "token") updateMessage(convId, botMsg.id, (m) => ({ ...m, content: m.content + e.text }));
          else if (e.type === "error") updateMessage(convId, botMsg.id, (m) => ({ ...m, error: e.message }));
        },
        ctrl.signal,
      );
    } catch (err) {
      if (!ctrl.signal.aborted)
        updateMessage(convId, botMsg.id, (m) => ({
          ...m,
          error: `Serveur injoignable (${apiUrl}). Vérifiez l'adresse dans ⚙️. ${(err as Error).message}`,
        }));
    } finally {
      updateMessage(convId, botMsg.id, (m) => ({ ...m, streaming: false }));
      setLoading(false);
      abortRef.current = null;
    }
  }

  function createConversation() {
    setModal(null);
    if (active.messages.length === 0) return;
    const c = newConversation();
    setConversations((cs) => [c, ...cs]);
    setActiveId(c.id);
  }

  function deleteConversation(id: string) {
    setConversations((cs) => {
      const rest = cs.filter((c) => c.id !== id);
      const next = rest.length ? rest : [newConversation()];
      if (id === activeId) setActiveId(next[0].id);
      return next;
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* En-tête */}
      <View style={styles.header}>
        <Pressable onPress={() => setModal("history")} hitSlop={10}>
          <Text style={styles.headerIcon}>☰</Text>
        </Pressable>
        <View style={styles.brand}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>+</Text>
          </View>
          <View>
            <Text style={styles.brandName}>MediQuery</Text>
            <Text style={styles.brandSub}>Assistant d'information médicale</Text>
          </View>
        </View>
        <Pressable onPress={() => setModal("settings")} hitSlop={10}>
          <Text style={styles.headerIcon}>⚙️</Text>
        </Pressable>
      </View>

      {status !== "ok" && (
        <Pressable style={styles.banner} onPress={checkServer}>
          <Text style={styles.bannerText}>
            {status === "offline"
              ? `Serveur injoignable (${apiUrl}). Touchez pour réessayer.`
              : "Clé GEMINI_API_KEY manquante côté serveur."}
          </Text>
        </Pressable>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {active.messages.length === 0 ? (
          <ScrollView contentContainerStyle={styles.welcome}>
            <View style={[styles.logo, styles.bigLogo]}>
              <Text style={[styles.logoText, { fontSize: 40 }]}>+</Text>
            </View>
            <Text style={styles.welcomeTitle}>Bonjour, je suis MediQuery</Text>
            <Text style={styles.welcomeText}>
              Posez vos questions sur les maladies, symptômes, traitements ou examens, en français ou en anglais.
              Réponses basées sur plus de 16 000 fiches MedQuAD (NIH).
            </Text>
            {SUGGESTIONS.map((s) => (
              <Pressable key={s} style={styles.suggestion} onPress={() => send(s)}>
                <Text style={styles.suggestionText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <FlatList
            ref={listRef}
            data={active.messages}
            keyExtractor={(m) => m.id}
            renderItem={({ item }) => <MessageBubble msg={item} />}
            contentContainerStyle={{ paddingVertical: 12 }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            keyboardShouldPersistTaps="handled"
          />
        )}

        {/* Zone de saisie */}
        <SafeAreaView edges={["bottom"]} style={styles.composer}>
          <Pressable style={styles.filterBtn} onPress={() => setModal("category")}>
            <Text style={styles.filterText} numberOfLines={1}>
              🏷️ {category ? categoryLabel(category) : "Toutes les catégories"} ▾
            </Text>
          </Pressable>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Posez votre question médicale…"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={2000}
            />
            {loading ? (
              <Pressable style={[styles.send, { backgroundColor: colors.danger }]} onPress={() => abortRef.current?.abort()}>
                <Text style={styles.sendText}>■</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.send, !input.trim() && { backgroundColor: "#B8CDD1" }]}
                disabled={!input.trim()}
                onPress={() => send(input)}
              >
                <Text style={styles.sendText}>➤</Text>
              </Pressable>
            )}
          </View>
          <Text style={styles.disclaimer}>
            Informations générales uniquement — ne remplace pas un avis médical. Urgence : 15 / 112.
          </Text>
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Historique */}
      <SheetModal visible={modal === "history"} title="Historique" onClose={() => setModal(null)}>
        <Pressable style={styles.newChat} onPress={createConversation}>
          <Text style={styles.newChatText}>+ Nouvelle conversation</Text>
        </Pressable>
        <ScrollView>
          {[...conversations]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((c) => (
              <Pressable
                key={c.id}
                style={[styles.listItem, c.id === active.id && styles.listItemActive]}
                onPress={() => {
                  setActiveId(c.id);
                  setModal(null);
                }}
              >
                <Text style={styles.listText} numberOfLines={1}>
                  {c.title}
                </Text>
                <Pressable onPress={() => deleteConversation(c.id)} hitSlop={10}>
                  <Text style={styles.deleteText}>🗑</Text>
                </Pressable>
              </Pressable>
            ))}
        </ScrollView>
      </SheetModal>

      {/* Filtre catégorie */}
      <SheetModal visible={modal === "category"} title="Filtrer par catégorie" onClose={() => setModal(null)}>
        <ScrollView>
          {[{ id: "", count: categories.reduce((a, c) => a + c.count, 0) }, ...categories].map((c) => (
            <Pressable
              key={c.id || "all"}
              style={[styles.listItem, (category ?? "") === c.id && styles.listItemActive]}
              onPress={() => {
                setCategory(c.id || null);
                setModal(null);
              }}
            >
              <Text style={styles.listText}>{c.id ? categoryLabel(c.id) : "Toutes les catégories"}</Text>
              <Text style={styles.count}>{c.count}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </SheetModal>

      {/* Paramètres */}
      <SheetModal visible={modal === "settings"} title="Paramètres" onClose={() => setModal(null)}>
        <View style={{ padding: 18, gap: 10 }}>
          <Text style={styles.label}>Adresse du serveur MediQuery (API FastAPI)</Text>
          <TextInput
            style={styles.settingsInput}
            value={apiDraft}
            onChangeText={setApiDraft}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.1.20:8000"
          />
          <Text style={styles.hint}>
            Sur un téléphone, utilisez l'adresse IP locale de votre PC (même réseau Wi-Fi), pas « localhost ».
          </Text>
          <Pressable
            style={styles.newChat}
            onPress={async () => {
              const url = apiDraft.trim().replace(/\/$/, "");
              await saveApiUrl(url);
              setApiUrl(url);
              setModal(null);
            }}
          >
            <Text style={styles.newChatText}>Enregistrer</Text>
          </Pressable>
        </View>
      </SheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.dark },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.dark,
  },
  headerIcon: { fontSize: 22, color: "#fff" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  bigLogo: { width: 72, height: 72, borderRadius: 20, marginBottom: 14 },
  logoText: { color: "#fff", fontSize: 24, fontWeight: "800", marginTop: -2 },
  brandName: { color: "#fff", fontSize: 17, fontWeight: "700" },
  brandSub: { color: "#8FB1B8", fontSize: 11 },
  banner: { backgroundColor: "#FFF4E5", padding: 10 },
  bannerText: { color: "#8A5300", fontSize: 13, textAlign: "center" },
  welcome: { flexGrow: 1, alignItems: "center", padding: 24, backgroundColor: colors.bg },
  welcomeTitle: { fontSize: 22, fontWeight: "700", color: colors.text, marginBottom: 8 },
  welcomeText: { color: colors.muted, textAlign: "center", lineHeight: 21, marginBottom: 20 },
  suggestion: {
    alignSelf: "stretch",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  suggestionText: { color: colors.text, fontSize: 14 },
  composer: { backgroundColor: colors.bg, paddingHorizontal: 12, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border },
  filterBtn: { alignSelf: "flex-start", paddingVertical: 4, marginBottom: 4 },
  filterText: { color: colors.primaryDark, fontSize: 13, fontWeight: "600" },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 14,
    padding: 6,
    gap: 6,
  },
  input: { flex: 1, fontSize: 15, maxHeight: 120, paddingVertical: 8, color: colors.text },
  send: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  sendText: { color: "#fff", fontSize: 17 },
  disclaimer: { fontSize: 10.5, color: colors.muted, textAlign: "center", marginVertical: 6 },
  newChat: { backgroundColor: colors.primary, margin: 14, padding: 13, borderRadius: 12, alignItems: "center" },
  newChatText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  listItemActive: { backgroundColor: colors.primarySoft },
  listText: { flex: 1, fontSize: 15, color: colors.text, marginRight: 10 },
  deleteText: { fontSize: 16 },
  count: { color: colors.muted, fontSize: 13 },
  label: { fontWeight: "600", color: colors.text },
  settingsInput: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, fontSize: 15, color: colors.text },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
