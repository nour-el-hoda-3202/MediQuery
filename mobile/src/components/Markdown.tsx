import { StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

/**
 * Rendu Markdown léger (titres, listes, **gras**, *italique*, citations [n])
 * suffisant pour les réponses de Gemini, sans dépendance native.
 */
interface Props {
  text: string;
  onCite?: (n: number) => void;
}

function renderInline(line: string, onCite?: (n: number) => void, keyPrefix = "") {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[\d{1,2}\])/g).filter(Boolean);
  return parts.map((p, i) => {
    const key = `${keyPrefix}-${i}`;
    if (p.startsWith("**") && p.endsWith("**"))
      return (
        <Text key={key} style={styles.bold}>
          {p.slice(2, -2)}
        </Text>
      );
    const cite = p.match(/^\[(\d{1,2})\]$/);
    if (cite)
      return (
        <Text key={key} style={styles.cite} onPress={() => onCite?.(Number(cite[1]))}>
          {` ${cite[1]} `}
        </Text>
      );
    if (p.length > 2 && p.startsWith("*") && p.endsWith("*"))
      return (
        <Text key={key} style={styles.italic}>
          {p.slice(1, -1)}
        </Text>
      );
    return <Text key={key}>{p}</Text>;
  });
}

export default function Markdown({ text, onCite }: Props) {
  const lines = text.split("\n");
  return (
    <View>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <View key={i} style={{ height: 6 }} />;

        const heading = line.match(/^#{1,6}\s+(.*)$/);
        if (heading)
          return (
            <Text key={i} style={[styles.text, styles.heading]}>
              {renderInline(heading[1], onCite, `h${i}`)}
            </Text>
          );

        const bullet = line.match(/^(\s*)[-*•]\s+(.*)$/);
        if (bullet)
          return (
            <View key={i} style={[styles.listRow, { paddingLeft: bullet[1].length * 6 }]}>
              <Text style={[styles.text, styles.marker]}>•</Text>
              <Text style={[styles.text, styles.listText]}>{renderInline(bullet[2], onCite, `b${i}`)}</Text>
            </View>
          );

        const numbered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
        if (numbered)
          return (
            <View key={i} style={[styles.listRow, { paddingLeft: numbered[1].length * 6 }]}>
              <Text style={[styles.text, styles.marker]}>{numbered[2]}.</Text>
              <Text style={[styles.text, styles.listText]}>{renderInline(numbered[3], onCite, `n${i}`)}</Text>
            </View>
          );

        return (
          <Text key={i} style={styles.text}>
            {renderInline(line, onCite, `p${i}`)}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  heading: { fontWeight: "700", fontSize: 16, marginTop: 6, marginBottom: 2 },
  bold: { fontWeight: "700" },
  italic: { fontStyle: "italic" },
  cite: {
    color: colors.primaryDark,
    backgroundColor: colors.primarySoft,
    fontWeight: "700",
    fontSize: 12,
  },
  listRow: { flexDirection: "row", marginVertical: 1 },
  marker: { width: 20, color: colors.primary, fontWeight: "700" },
  listText: { flex: 1 },
});
