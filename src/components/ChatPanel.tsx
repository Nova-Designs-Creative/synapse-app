"use client";

import { useRef, useState } from "react";
import { ArrowDownToLine, SendHorizonal, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessageRow, QuickPromptKind } from "@/lib/types";

type ChatPanelProps = {
  messages: ChatMessageRow[];
  streamingText: string;
  loading: boolean;
  prefillText: string;
  hasPendingReview: boolean;
  onClearPrefill: () => void;
  onSend: (content: string, mode?: QuickPromptKind) => Promise<void>;
  onInsertLastAssistant: () => void;
  onInsertMessage: (content: string) => void;
};

const quickActions: Array<{ label: string; mode: QuickPromptKind }> = [
  { label: "Generate notes", mode: "generate-notes" },
  { label: "Summarize", mode: "summarize" },
  { label: "Expand idea", mode: "expand" },
];

function AssistantMessage({ content, onInsert }: { content: string; onInsert?: () => void }) {
  const [inserted, setInserted] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleInsert = () => {
    if (!onInsert) return;
    onInsert();
    setInserted(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setInserted(false), 2000);
  };

  return (
    <div className="group relative">
      <div className="ai-response min-w-0 text-sm leading-6 text-[var(--foreground)]">
        <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => (
            <a
              {...props}
              className="text-[var(--accent)] underline decoration-[var(--accent)]/35 underline-offset-3 transition hover:text-[var(--accent-hover)]"
              target="_blank"
              rel="noreferrer"
            />
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className);
            if (!isBlock) {
              return (
                <code
                  {...props}
                  className="rounded-md bg-black/8 px-1.5 py-0.5 font-mono text-[0.85em] dark:bg-white/8"
                >
                  {children}
                </code>
              );
            }

            return (
              <code {...props} className={className}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
      </div>
      {onInsert && (
        <button
          onClick={handleInsert}
          className="mt-2 flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--editor-bg)] px-2.5 py-1 text-[11px] text-[var(--muted)] opacity-0 transition hover:border-[var(--accent)]/50 hover:text-[var(--accent)] group-hover:opacity-100"
        >
          <ArrowDownToLine size={11} />
          {inserted ? "Inserted!" : "Insert into page"}
        </button>
      )}
    </div>
  );
}

export function ChatPanel({
  messages,
  streamingText,
  loading,
  prefillText,
  hasPendingReview,
  onClearPrefill,
  onSend,
  onInsertLastAssistant,
  onInsertMessage,
}: ChatPanelProps) {
  const [input, setInput] = useState("");

  const submit = async (mode?: QuickPromptKind) => {
    const text = (prefillText || input).trim();
    if (!text || loading) return;
    setInput("");
    onClearPrefill();
    await onSend(text, mode);
  };

  return (
    <section className="flex h-full flex-col bg-[var(--panel-bg)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-[var(--accent)]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">AI Chat</h2>
        </div>
        <button
          className="rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--muted)] transition hover:text-[var(--foreground)]"
          onClick={onInsertLastAssistant}
        >
          {hasPendingReview ? "Review open" : "Review last"}
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && !streamingText && (
          <div className="flex flex-col items-center gap-2 pt-8 text-center text-[var(--muted)]">
            <Sparkles size={28} className="text-[var(--accent)]/40" />
            <p className="text-sm font-medium">Ask AI anything about your notes</p>
            <p className="text-xs opacity-60">Select text in the editor then click &ldquo;Ask AI&rdquo;</p>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={
                message.role === "user"
                  ? "max-w-[85%] min-w-0 overflow-hidden rounded-2xl rounded-br-md bg-[var(--accent)] px-3.5 py-2.5 text-sm leading-6 whitespace-pre-wrap break-words text-white"
                  : "max-w-[85%] min-w-0 overflow-hidden rounded-2xl rounded-bl-md border border-[var(--border)] bg-[var(--editor-bg)] px-3.5 py-2.5 text-[var(--foreground)]"
              }
            >
              {message.role === "assistant" ? <AssistantMessage content={message.content} onInsert={() => onInsertMessage(message.content)} /> : message.content}
            </div>
          </div>
        ))}

        {streamingText && (
          <div className="flex justify-start">
            <div className="max-w-[85%] min-w-0 overflow-hidden rounded-2xl rounded-bl-md border border-[var(--accent)]/30 bg-[var(--editor-bg)] px-3.5 py-2.5 text-[var(--foreground)]">
              <AssistantMessage content={streamingText} onInsert={() => onInsertMessage(streamingText)} />
              <span className="ml-1 inline-block h-3.5 w-0.5 animate-pulse rounded bg-[var(--accent)]" />
            </div>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-1.5 border-t border-[var(--border)] px-4 pt-2 pb-1">
        {quickActions.map((action) => (
          <button
            key={action.mode}
            className="rounded-full border border-[var(--border)] px-3 py-1 text-[11px] font-medium text-[var(--muted)] transition hover:border-[var(--accent)]/50 hover:text-[var(--accent)] disabled:opacity-40"
            onClick={() => submit(action.mode)}
            disabled={loading}
          >
            {action.label}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="flex gap-2 px-4 pb-4 pt-2">
        <textarea
          className="min-h-20 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--editor-bg)] px-3 py-2.5 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]/50 focus:ring-1 focus:ring-[var(--accent)]/30 transition"
          placeholder="Ask for research, rewrite, or ideation..."
          value={prefillText || input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <button
          className="flex items-center justify-center rounded-xl bg-[var(--accent)] px-3 text-white shadow-lg shadow-[var(--accent)]/25 transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
          onClick={() => submit()}
          disabled={loading || !(prefillText || input).trim()}
        >
          {loading ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          ) : (
            <SendHorizonal size={16} />
          )}
        </button>
      </div>
    </section>
  );
}
