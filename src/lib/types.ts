export type UserProfile = {
  id: string;
  email?: string;
};

export type DocumentRow = {
  id: string;
  title: string;
  content: unknown;
  icon?: string;
  cover?: string;
  parent_id?: string | null;
  user_id: string;
  created_at: string;
  updated_at: string;
};

export type ChatMessageRow = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  document_id: string;
  user_id: string;
  created_at: string;
};

export type EditorAiAction = {
  id: string;
  mode: "append" | "replace";
  content: string;
};

export type PendingAiReview = {
  id: string;
  content: string;
  baseContent: string;
  sourceDocumentId: string;
  sourceDocumentTitle: string;
};

export type QuickPromptKind = "generate-notes" | "summarize" | "expand";
