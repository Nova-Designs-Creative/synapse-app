"use server";

import type { QuickPromptKind } from "@/lib/types";

const templates: Record<QuickPromptKind, string> = {
  "generate-notes": "Generate structured notes from the context below.",
  summarize: "Summarize the context below into concise key points.",
  expand: "Expand this idea into a richer draft with examples.",
};

export async function buildQuickPrompt(kind: QuickPromptKind, text: string) {
  const trimmed = text.trim();
  const intro = templates[kind];
  if (!trimmed) {
    return `${intro} If no context is provided, ask one clarifying question first.`;
  }

  return `${intro}\n\nContext:\n${trimmed}`;
}
