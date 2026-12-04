import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage } from "../types";
import { categoryLabel } from "../categories";

/** Transforme les citations [n] en liens internes pour les afficher comme des pastilles. */
const linkCitations = (text: string, msgId: string) =>
  text.replace(/\[(\d{1,2})\](?!\()/g, (_, n) => `[${n}](#src-${msgId}-${n})`);

export default function MessageBubble({ msg }: { msg: ChatMessage }) {
  const [showSources, setShowSources] = useState(false);
  const [openSource, setOpenSource] = useState<number | null>(null);

  if (msg.role === "user") {
    return (
      <div className="row user">
        <div className="bubble user-bubble">{msg.content}</div>
      </div>
    );
  }

  const focusSource = (n: number) => {
    setShowSources(true);
    setOpenSource(n);
    setTimeout(() => document.getElementById(`card-${msg.id}-${n}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  return (
    <div className="row assistant">
      <div className="avatar">+</div>
      <div className="bubble assistant-bubble">
        {msg.content ? (
          <div className="markdown">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ href, children }) => {
                  const m = href?.match(/^#src-.+-(\d+)$/);
                  if (m)
                    return (
                      <button className="cite" onClick={() => focusSource(Number(m[1]))} title="Voir la source">
                        {children}
                      </button>
                    );
                  return (
                    <a href={href} target="_blank" rel="noreferrer">
                      {children}
                    </a>
                  );
                },
              }}
            >
              {linkCitations(msg.content, msg.id)}
            </ReactMarkdown>
            {msg.streaming && <span className="caret" />}
          </div>
        ) : msg.streaming ? (
          <div className="typing">
            <span />
            <span />
            <span />
          </div>
        ) : null}

        {msg.error && <div className="error">⚠️ {msg.error}</div>}

        {msg.sources && msg.sources.length > 0 && (
          <div className="sources">
            <button className="sources-toggle" onClick={() => setShowSources((s) => !s)}>
              📚 {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""} MedQuAD {showSources ? "▲" : "▼"}
            </button>
            {showSources && (
              <div className="source-list">
                {msg.sources.map((s) => (
                  <div
                    key={s.id}
                    id={`card-${msg.id}-${s.id}`}
                    className={`source-card ${openSource === s.id ? "open" : ""}`}
                    onClick={() => setOpenSource(openSource === s.id ? null : s.id)}
                  >
                    <div className="source-head">
                      <span className="source-num">{s.id}</span>
                      <span className="source-q">{s.question}</span>
                    </div>
                    <div className="source-meta">
                      <span className="chip">{categoryLabel(s.category)}</span>
                      <span className="score">
                        <span className="score-bar">
                          <span style={{ width: `${Math.round(s.score * 100)}%` }} />
                        </span>
                        {Math.round(s.score * 100)}%
                      </span>
                    </div>
                    {openSource === s.id && <p className="source-text">{s.text}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
