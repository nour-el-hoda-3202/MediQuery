import { useEffect, useRef, useState } from "react";
import Sidebar from "./components/Sidebar";
import MessageBubble from "./components/MessageBubble";
import { fetchCategories, fetchHealth, streamChat } from "./api";
import { categoryLabel, SUGGESTIONS } from "./categories";
import { loadConversations, newConversation, saveConversations, uid } from "./storage";
import type { Category, ChatMessage, Conversation } from "./types";

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const saved = loadConversations();
    return saved.length ? saved : [newConversation()];
  });
  const [activeId, setActiveId] = useState(() => conversations[0].id);
  const [input, setInput] = useState("");
  const [category, setCategory] = useState<string>("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [status, setStatus] = useState<"ok" | "offline" | "nokey">("ok");
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];

  useEffect(() => {
    fetchHealth()
      .then((h) => setStatus(h.llm_configured ? "ok" : "nokey"))
      .catch(() => setStatus("offline"));
    fetchCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    // on ne sauvegarde pas les états transitoires de streaming
    saveConversations(conversations.map((c) => ({ ...c, messages: c.messages.map((m) => ({ ...m, streaming: false })) })));
  }, [conversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages]);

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
              title: c.messages.length ? c.title : message.slice(0, 60),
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
        { message, history, category: category || null, topK: 5 },
        (e) => {
          if (e.type === "sources") updateMessage(convId, botMsg.id, (m) => ({ ...m, sources: e.sources }));
          else if (e.type === "token") updateMessage(convId, botMsg.id, (m) => ({ ...m, content: m.content + e.text }));
          else if (e.type === "error") updateMessage(convId, botMsg.id, (m) => ({ ...m, error: e.message }));
        },
        ctrl.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError")
        updateMessage(convId, botMsg.id, (m) => ({
          ...m,
          error: `Impossible de contacter le serveur MediQuery. ${(err as Error).message}`,
        }));
    } finally {
      updateMessage(convId, botMsg.id, (m) => ({ ...m, streaming: false }));
      setLoading(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  }

  function createConversation() {
    if (active.messages.length === 0) return setSidebarOpen(false);
    const c = newConversation();
    setConversations((cs) => [c, ...cs]);
    setActiveId(c.id);
    setSidebarOpen(false);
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
    <div className="layout">
      <Sidebar
        conversations={conversations}
        activeId={active.id}
        open={sidebarOpen}
        onSelect={(id) => {
          setActiveId(id);
          setSidebarOpen(false);
        }}
        onNew={createConversation}
        onDelete={deleteConversation}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="chat">
        <header className="topbar">
          <button className="menu" onClick={() => setSidebarOpen(true)} aria-label="Menu">
            ☰
          </button>
          <h1>{active.title}</h1>
          <select value={category} onChange={(e) => setCategory(e.target.value)} title="Filtrer par catégorie">
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c.id)} ({c.count})
              </option>
            ))}
          </select>
        </header>

        {status !== "ok" && (
          <div className="banner">
            {status === "offline"
              ? "Serveur MediQuery injoignable : lancez le backend (uvicorn app.main:app --port 8000)."
              : "Clé GEMINI_API_KEY manquante dans backend/.env : les réponses ne pourront pas être générées."}
          </div>
        )}

        <section className="messages">
          {active.messages.length === 0 ? (
            <div className="welcome">
              <img src="/logo.svg" alt="" />
              <h2>Bonjour, je suis MediQuery</h2>
              <p>
                Posez-moi vos questions sur les maladies, symptômes, traitements ou examens médicaux, en français
                ou en anglais. Mes réponses s'appuient sur plus de 16 000 fiches MedQuAD (NIH).
              </p>
              <div className="suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            active.messages.map((m) => <MessageBubble key={m.id} msg={m} />)
          )}
          <div ref={endRef} />
        </section>

        <footer className="composer">
          {category && (
            <div className="filter-chip">
              Filtre : {categoryLabel(category)} <button onClick={() => setCategory("")}>×</button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <textarea
              ref={inputRef}
              value={input}
              rows={1}
              placeholder="Posez votre question médicale…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
            />
            {loading ? (
              <button type="button" className="send stop" onClick={() => abortRef.current?.abort()} title="Arrêter">
                ■
              </button>
            ) : (
              <button type="submit" className="send" disabled={!input.trim()} title="Envoyer">
                ➤
              </button>
            )}
          </form>
          <p className="disclaimer">
            MediQuery fournit des informations générales et ne remplace pas l'avis d'un professionnel de santé. En cas
            d'urgence, appelez le 15 ou le 112.
          </p>
        </footer>
      </main>
    </div>
  );
}
