import { useState } from "react";
import { MarkdownMessage } from "./MarkdownMessage";
import type { FeedbackVote, MessageFeedback } from "../lib/feedback";

export function ChatTurn({
  role,
  content,
  index,
  feedback,
  onFeedback,
  showActions,
}: {
  role: "user" | "assistant";
  content: string;
  index: number;
  feedback?: MessageFeedback | null;
  onFeedback?: (vote: FeedbackVote, note?: string) => void;
  showActions?: boolean;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState(feedback?.note ?? "");
  const [copied, setCopied] = useState(false);

  if (role === "user") {
    return (
      <div className="chat-turn chat-turn-user" data-index={index}>
        <div className="chat-bubble-user">{content}</div>
      </div>
    );
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  function submitNote() {
    if (!feedback?.vote) return;
    onFeedback?.(feedback.vote, note);
    setNoteOpen(false);
  }

  return (
    <div className="chat-turn chat-turn-assistant" data-index={index}>
      <div className="chat-assistant-body">
        <MarkdownMessage content={content} />
      </div>
      {showActions && (
        <div className="chat-actions" role="group" aria-label="Actions sur la réponse">
          <button
            type="button"
            className="chat-action"
            title="Copier"
            aria-label="Copier la réponse"
            onClick={() => void copyText()}
          >
            {copied ? "✓" : "⧉"}
          </button>
          <button
            type="button"
            className={`chat-action ${feedback?.vote === "up" ? "active" : ""}`}
            title="Utile"
            aria-label="Réponse utile"
            aria-pressed={feedback?.vote === "up"}
            onClick={() => onFeedback?.("up")}
          >
            👍
          </button>
          <button
            type="button"
            className={`chat-action ${feedback?.vote === "down" ? "active" : ""}`}
            title="Pas utile"
            aria-label="Réponse pas utile"
            aria-pressed={feedback?.vote === "down"}
            onClick={() => {
              onFeedback?.("down");
              setNoteOpen(true);
            }}
          >
            👎
          </button>
          <button
            type="button"
            className="chat-action"
            title="Ajouter une note"
            aria-label="Ajouter une note libre"
            onClick={() => setNoteOpen((v) => !v)}
          >
            ✎
          </button>
        </div>
      )}
      {noteOpen && (
        <div className="chat-feedback-note">
          <label>
            Note libre (optionnelle)
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Ex. notes OCR fausses, question trop vague…"
            />
          </label>
          <div className="chat-feedback-note-actions">
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => setNoteOpen(false)}
            >
              Fermer
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!feedback?.vote}
              onClick={submitNote}
            >
              Envoyer la note
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
