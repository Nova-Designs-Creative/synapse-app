"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { buildQuickPrompt } from "@/app/actions";
import { getInsforgeClient, isInsforgeConfigured } from "@/lib/insforge";
import type {
  ChatMessageRow,
  DocumentRow,
  EditorAiAction,
  PendingAiReview,
  QuickPromptKind,
  UserProfile,
} from "@/lib/types";
import { contentToPlainText, deriveTitleFromText } from "@/lib/utils";
import { AuthPanel } from "@/components/AuthPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { EditorPanel } from "@/components/EditorPanel";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { Sidebar } from "@/components/Sidebar";

function draftId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random()}`;
}

export function AppShell() {
  const insforge = getInsforgeClient();
  const [sessionUser, setSessionUser] = useState<UserProfile | null>(null);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [prefillText, setPrefillText] = useState("");
  const [editorAction, setEditorAction] = useState<EditorAiAction | null>(null);
  const [pendingAiReview, setPendingAiReview] = useState<PendingAiReview | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestEditorContent = useRef<unknown>([]);
  const dragRef = useRef<{ target: "sidebar" | "chat"; lastX: number } | null>(null);

  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [chatWidth, setChatWidth] = useState(320);

  const { theme, setTheme } = useTheme();

  const activeDocument = useMemo(
    () => documents.find((doc) => doc.id === activeDocumentId) ?? null,
    [documents, activeDocumentId],
  );

  const hydrate = useCallback(async () => {
    if (!insforge) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data: userData } = await insforge.auth.getCurrentUser();
    if (!userData?.user) {
      setSessionUser(null);
      setLoading(false);
      return;
    }

    setSessionUser({ id: userData.user.id, email: userData.user.email ?? "" });

    const docsQuery = await insforge.database
      .from("documents")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!docsQuery.error) {
      const rows = (docsQuery.data ?? []) as DocumentRow[];
      setDocuments(rows);
      setActiveDocumentId(rows[0]?.id ?? null);
    }

    setLoading(false);
  }, [insforge]);

  const loadMessages = useCallback(async (documentId: string) => {
    if (!insforge) {
      return;
    }

    const query = await insforge.database
      .from("chat_messages")
      .select("*")
      .eq("document_id", documentId)
      .order("created_at", { ascending: true });

    if (!query.error) {
      setMessages((query.data ?? []) as ChatMessageRow[]);
    }
  }, [insforge]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void hydrate();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [hydrate]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.lastX;
      d.lastX = e.clientX;
      if (d.target === "sidebar") setSidebarWidth((w) => Math.max(160, Math.min(480, w + dx)));
      else setChatWidth((w) => Math.max(200, Math.min(620, w + dx)));
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const selectDocument = async (id: string) => {
    setPendingAiReview(null);
    setEditorAction(null);
    setActiveDocumentId(id);
    await loadMessages(id);
  };

  const createDocument = async (options?: {
    parentId?: string;
    title?: string;
    content?: unknown;
  }) => {
    if (!sessionUser || !insforge) return;

    const insertQuery = await insforge.database
      .from("documents")
      .insert([
        {
          title: options?.title ?? "Untitled",
          content: options?.content ?? [{ type: "paragraph", content: "" }],
          user_id: sessionUser.id,
          parent_id: options?.parentId ?? null,
        },
      ])
      .select("*")
      .single();

    if (insertQuery.error || !insertQuery.data) {
      return;
    }

    const next = insertQuery.data as DocumentRow;
    setPendingAiReview(null);
    setEditorAction(null);
    setDocuments((prev) => [next, ...prev]);
    setActiveDocumentId(next.id);
    setMessages([]);
    await loadMessages(next.id);
  };

  const saveDocument = async (patch: Partial<Pick<DocumentRow, "title" | "content">>) => {
    if (!activeDocumentId || !sessionUser || !insforge) return;

    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === activeDocumentId
          ? {
              ...doc,
              ...patch,
              updated_at: new Date().toISOString(),
            }
          : doc,
      ),
    );

    await insforge.database
      .from("documents")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", activeDocumentId)
      .eq("user_id", sessionUser.id);
  };

  const onContentChange = (content: unknown) => {
    latestEditorContent.current = content;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      void saveDocument({ content });
    }, 700);
  };

  const createVersion = async () => {
    if (!activeDocument || !sessionUser || !insforge) return;

    await insforge.database.from("document_versions").insert([
      {
        document_id: activeDocument.id,
        title: activeDocument.title,
        content: latestEditorContent.current || activeDocument.content,
        user_id: sessionUser.id,
      },
    ]);
  };

  const changeIcon = async (icon: string) => {
    if (!activeDocumentId || !sessionUser || !insforge) return;
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === activeDocumentId ? { ...doc, icon } : doc)),
    );
    await insforge.database
      .from("documents")
      .update({ icon })
      .eq("id", activeDocumentId)
      .eq("user_id", sessionUser.id);
  };

  const changeCover = async (cover: string) => {
    if (!activeDocumentId || !sessionUser || !insforge) return;
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === activeDocumentId ? { ...doc, cover } : doc)),
    );
    await insforge.database
      .from("documents")
      .update({ cover })
      .eq("id", activeDocumentId)
      .eq("user_id", sessionUser.id);
  };

  const reorderDocuments = (reordered: DocumentRow[]) => {
    setDocuments(reordered);
  };

  const createSubPageDocument = async (parentId: string): Promise<{ id: string; title: string } | null> => {
    if (!sessionUser || !insforge) return null;

    const insertQuery = await insforge.database
      .from("documents")
      .insert([
        {
          title: "Untitled",
          content: [{ type: "paragraph", content: "" }],
          user_id: sessionUser.id,
          parent_id: parentId,
        },
      ])
      .select("*")
      .single();

    if (insertQuery.error || !insertQuery.data) return null;

    const next = insertQuery.data as DocumentRow;
    setDocuments((prev) => [next, ...prev]);
    return { id: next.id, title: next.title };
  };

  const uploadAttachment = async (file: File) => {
    if (!activeDocumentId || !sessionUser || !insforge) return;

    const key = `${sessionUser.id}/${activeDocumentId}/${Date.now()}-${file.name}`;

    const upload = await insforge.storage.from("documents").upload(key, file);
    if (upload.error || !upload.data) {
      return;
    }

    const url = upload.data.url;

    await insforge.database.from("files").insert([
      {
        user_id: sessionUser.id,
        document_id: activeDocumentId,
        url,
        storage_key: key,
        file_name: file.name,
      },
    ]);

    setEditorAction({
      id: draftId(),
      mode: "append",
      content: `${file.name}: ${url}`,
    });
  };

  const uploadFile = async (file: File): Promise<string> => {
    if (!activeDocumentId || !sessionUser || !insforge) return "";
    const key = `${sessionUser.id}/${activeDocumentId}/${Date.now()}-${file.name}`;
    const upload = await insforge.storage.from("media").upload(key, file);
    if (upload.error || !upload.data) return "";
    return upload.data.url;
  };

  const sendMessage = async (content: string, mode?: QuickPromptKind) => {
    if (!activeDocument || !sessionUser || !insforge) return;

    setChatLoading(true);

    const normalizedMode = mode ?? "default";
    const prompt = mode ? await buildQuickPrompt(mode, content) : content;
    const documentContent = contentToPlainText(latestEditorContent.current || activeDocument.content);

    const userMessage: ChatMessageRow = {
      id: draftId(),
      role: "user",
      content: prompt,
      document_id: activeDocument.id,
      user_id: sessionUser.id,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);

    await insforge.database.from("chat_messages").insert([
      {
        role: "user",
        content: prompt,
        document_id: activeDocument.id,
        user_id: sessionUser.id,
      },
    ]);

    const history = [...messages, userMessage].map((message) => ({
      role: message.role,
      content: message.content,
    }));

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: history,
        mode: normalizedMode,
        selectedText: prefillText,
        documentTitle: activeDocument.title,
        documentContent,
      }),
    });

    if (!response.body) {
      setChatLoading(false);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      fullResponse += chunk;
      setStreamingText(fullResponse);
    }

    const assistantMessage: ChatMessageRow = {
      id: draftId(),
      role: "assistant",
      content: fullResponse,
      document_id: activeDocument.id,
      user_id: sessionUser.id,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, assistantMessage]);
    setStreamingText("");
    setPrefillText("");

    await insforge.database.from("chat_messages").insert([
      {
        role: "assistant",
        content: fullResponse,
        document_id: activeDocument.id,
        user_id: sessionUser.id,
      },
    ]);

    setChatLoading(false);
  };

  const insertLastAssistant = () => {
    const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant");
    if (lastAssistant && activeDocument) {
      setPendingAiReview({
        id: draftId(),
        content: lastAssistant.content,
        baseContent: contentToPlainText(latestEditorContent.current || activeDocument.content),
        sourceDocumentId: activeDocument.id,
        sourceDocumentTitle: activeDocument.title,
      });
    }
  };

  const applyAiReviewToCurrent = (mode: EditorAiAction["mode"]) => {
    if (!pendingAiReview) return;

    setEditorAction({
      id: draftId(),
      mode,
      content: pendingAiReview.content,
    });
    setPendingAiReview(null);
  };

  const createDocumentFromAiReview = async (asSubPage: boolean) => {
    if (!pendingAiReview) return;

    await createDocument({
      parentId: asSubPage ? activeDocumentId ?? undefined : undefined,
      title: deriveTitleFromText(pendingAiReview.content, asSubPage ? "AI Subpage" : "AI Page"),
      content: pendingAiReview.content,
    });
  };

  const signOut = async () => {
    if (!insforge) {
      return;
    }

    await insforge.auth.signOut();
    setSessionUser(null);
    setDocuments([]);
    setActiveDocumentId(null);
    setMessages([]);
    setPendingAiReview(null);
    setEditorAction(null);
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  if (!isInsforgeConfigured || !insforge) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-6">
        <div className="max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--editor-bg)] p-8 shadow-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Synapse</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--foreground)]">Missing environment variables</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            Set NEXT_PUBLIC_INSFORGE_URL and NEXT_PUBLIC_INSFORGE_ANON_KEY in .env.local, then restart the dev server.
          </p>
          <p className="mt-3 rounded-xl bg-[var(--accent)]/8 px-4 py-3 font-mono text-xs text-[var(--foreground)]/70">
            NEXT_PUBLIC_INSFORGE_URL=https://pbdqb978.us-east.insforge.app
            <br />
            NEXT_PUBLIC_INSFORGE_ANON_KEY=ik_replace_with_project_anon_key
          </p>
        </div>
      </div>
    );
  }

  if (!sessionUser) {
    return <AuthPanel onAuthed={hydrate} />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#0f1017]">
      {/* Sidebar */}
      <div style={{ width: sidebarWidth, flexShrink: 0, height: "100%", overflow: "hidden" }}>
        <Sidebar
          documents={documents}
          activeDocumentId={activeDocumentId}
          onCreateDocument={() => createDocument()}
          onCreateSubPage={(parentId) => createDocument({ parentId })}
          onSelectDocument={(id) => {
            void selectDocument(id);
          }}
          onReorderDocuments={reorderDocuments}
          onSignOut={signOut}
          onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
          isDark={theme === "dark"}
        />
      </div>

      {/* Draggable divider 1 */}
      <div
        className="group relative h-full w-1 shrink-0 cursor-col-resize bg-white/4"
        onMouseDown={(e) => {
          e.preventDefault();
          dragRef.current = { target: "sidebar", lastX: e.clientX };
          document.body.style.cursor = "col-resize";
          document.body.style.userSelect = "none";
        }}
      >
        <div className="absolute inset-y-0 -left-1 -right-1 transition-colors group-hover:bg-violet-500/30 group-active:bg-violet-500/50" />
      </div>

      {/* Chat panel */}
      <div style={{ width: chatWidth, flexShrink: 0, height: "100%", overflow: "hidden" }}>
        <ChatPanel
          messages={messages}
          streamingText={streamingText}
          loading={chatLoading}
          prefillText={prefillText}
          hasPendingReview={Boolean(pendingAiReview)}
          onClearPrefill={() => setPrefillText("")}
          onSend={sendMessage}
          onInsertLastAssistant={insertLastAssistant}
          onInsertMessage={(content) => {
            if (!activeDocument) return;
            setPendingAiReview({
              id: draftId(),
              content,
              baseContent: contentToPlainText(latestEditorContent.current || activeDocument.content),
              sourceDocumentId: activeDocument.id,
              sourceDocumentTitle: activeDocument.title,
            });
          }}
        />
      </div>

      {/* Draggable divider 2 */}
      <div
        className="group relative h-full w-1 shrink-0 cursor-col-resize bg-white/4"
        onMouseDown={(e) => {
          e.preventDefault();
          dragRef.current = { target: "chat", lastX: e.clientX };
          document.body.style.cursor = "col-resize";
          document.body.style.userSelect = "none";
        }}
      >
        <div className="absolute inset-y-0 -left-1 -right-1 transition-colors group-hover:bg-violet-500/30 group-active:bg-violet-500/50" />
      </div>

      {/* Editor panel */}
      <div className="h-full min-w-0 flex-1">
        <EditorPanel
          key={activeDocument?.id ?? "empty-editor"}
          document={activeDocument}
          parentDocument={activeDocument?.parent_id ? (documents.find((d) => d.id === activeDocument.parent_id) ?? null) : null}
          editorAction={editorAction}
          onEditorActionApplied={() => setEditorAction(null)}
          onChangeTitle={async (title) => saveDocument({ title })}
          onChangeContent={onContentChange}
          onAskAiFromSelection={(selected) => setPrefillText(selected)}
          onCreateVersion={createVersion}
          onUploadAttachment={uploadAttachment}
          onUploadFile={uploadFile}
          onChangeIcon={changeIcon}
          onChangeCover={changeCover}
          onNavigateToParent={(id) => { void selectDocument(id); }}
          onCreateSubPage={activeDocument ? () => createSubPageDocument(activeDocument.id) : undefined}
          pendingAiReview={pendingAiReview}
          onApproveAiReplace={() => applyAiReviewToCurrent("replace")}
          onApproveAiAppend={() => applyAiReviewToCurrent("append")}
          onApproveAiNewPage={() => {
            void createDocumentFromAiReview(false);
          }}
          onApproveAiSubPage={() => {
            void createDocumentFromAiReview(true);
          }}
          onDismissAiReview={() => setPendingAiReview(null)}
        />
      </div>
    </div>
  );
}
