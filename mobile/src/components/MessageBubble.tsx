import { memo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Markdown from "./Markdown";
import { categoryLabel } from "../categories";
import { colors } from "../theme";
import type { ChatMessage } from "../types";

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const [showSources, setShowSources] = useState(false);
  const [openSource, setOpenSource] = useState<number | null>(null);

  if (msg.role === "user") {
    return (
      <View style={[styles.row, { justifyContent: "flex-end" }]}>
        <View style={[styles.bubble, styles.userBubble]}>
          <Text style={styles.userText}>{msg.content}</Text>
        </View>
      </View>
    );
  }

  const onCite = (n: number) => {
    setShowSources(true);
    setOpenSource(n);
  };

  return (
    <View style={styles.row}>
      <View style={[styles.bubble, styles.botBubble]}>
        {msg.content ? (
          <Markdown text={msg.content} onCite={onCite} />
        ) : msg.streaming ? (
          <View style={styles.thinking}>
            <ActivityIndicator color={colors.primary} size="small" />
            <Text style={styles.thinkingText}>Recherche dans la base médicale…</Text>
          </View>
        ) : null}

        {msg.error ? <Text style={styles.error}>⚠️ {msg.error}</Text> : null}

        {msg.sources && msg.sources.length > 0 && (
          <View style={styles.sources}>
            <Pressable onPress={() => setShowSources((s) => !s)}>
              <Text style={styles.sourcesToggle}>
                📚 {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""} MedQuAD {showSources ? "▲" : "▼"}
              </Text>
            </Pressable>
            {showSources &&
              msg.sources.map((s) => (
                <Pressable
                  key={s.id}
                  style={[styles.card, openSource === s.id && styles.cardOpen]}
                  onPress={() => setOpenSource(openSource === s.id ? null : s.id)}
                >
                  <View style={styles.cardHead}>
                    <Text style={styles.num}>{s.id}</Text>
                    <Text style={styles.cardQ}>{s.question}</Text>
                  </View>
                  <View style={styles.meta}>
                    <Text style={styles.chip}>{categoryLabel(s.category)}</Text>
                    <View style={styles.scoreWrap}>
                      <View style={styles.scoreBar}>
                        <View style={[styles.scoreFill, { width: `${Math.round(s.score * 100)}%` }]} />
                      </View>
                      <Text style={styles.scoreText}>{Math.round(s.score * 100)}%</Text>
                    </View>
                  </View>
                  {openSource === s.id && <Text style={styles.cardText}>{s.text}</Text>}
                </Pressable>
              ))}
          </View>
        )}
      </View>
    </View>
  );
}

export default memo(MessageBubble);

const styles = StyleSheet.create({
  row: { flexDirection: "row", marginVertical: 6, paddingHorizontal: 12 },
  bubble: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  userBubble: { backgroundColor: colors.primary, maxWidth: "85%", borderBottomRightRadius: 4 },
  userText: { color: "#fff", fontSize: 15, lineHeight: 22 },
  botBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flex: 1,
    borderTopLeftRadius: 4,
  },
  thinking: { flexDirection: "row", alignItems: "center", gap: 8 },
  thinkingText: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger, backgroundColor: "#FDECEA", padding: 8, borderRadius: 8, marginTop: 6, fontSize: 14 },
  sources: { marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  sourcesToggle: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, marginTop: 8 },
  cardOpen: { borderColor: colors.primary },
  cardHead: { flexDirection: "row", gap: 8 },
  num: {
    backgroundColor: colors.primary,
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    minWidth: 22,
    textAlign: "center",
    borderRadius: 6,
    overflow: "hidden",
    paddingVertical: 1,
  },
  cardQ: { flex: 1, fontWeight: "600", fontSize: 14, color: colors.text },
  meta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  chip: {
    fontSize: 12,
    color: colors.primaryDark,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: "hidden",
  },
  scoreWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  scoreBar: { width: 60, height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: "hidden" },
  scoreFill: { height: "100%", backgroundColor: colors.primary },
  scoreText: { fontSize: 12, color: colors.muted },
  cardText: { fontSize: 13, color: "#3C4D56", marginTop: 8, lineHeight: 19 },
});
