import type { Conversation } from "../types";

interface Props {
  conversations: Conversation[];
  activeId: string;
  open: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export default function Sidebar({ conversations, activeId, open, onSelect, onNew, onDelete, onClose }: Props) {
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <>
      <div className={`backdrop ${open ? "show" : ""}`} onClick={onClose} />
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <img src="/logo.svg" alt="" />
          <div>
            <strong>MediQuery</strong>
            <small>Assistant d'information médicale</small>
          </div>
        </div>
        <button className="new-chat" onClick={onNew}>
          + Nouvelle conversation
        </button>
        <div className="history-label">Historique</div>
        <nav className="history">
          {sorted.map((c) => (
            <div
              key={c.id}
              className={`history-item ${c.id === activeId ? "active" : ""}`}
              onClick={() => onSelect(c.id)}
            >
              <span className="history-title">{c.title}</span>
              <button
                className="delete"
                title="Supprimer"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(c.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </nav>
        <p className="sidebar-foot">
          Données : MedQuAD (NIH) · LLM : Google Gemini
        </p>
      </aside>
    </>
  );
}
