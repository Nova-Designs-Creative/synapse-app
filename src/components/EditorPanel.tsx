"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, FileText, ImagePlus, Paperclip, Smile, Sparkles, Type } from "lucide-react";
import { BlockNoteView } from "@blocknote/mantine";
import {
  createReactBlockSpec,
  FormattingToolbar,
  FormattingToolbarController,
  getFormattingToolbarItems,
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
  useBlockNoteEditor,
  useCreateBlockNote,
  useEditorSelectionChange,
} from "@blocknote/react";
import "@blocknote/mantine/style.css";
import { BlockNoteSchema, createCodeBlockSpec, defaultBlockSpecs, filterSuggestionItems, type Block } from "@blocknote/core";
import { codeBlockOptions } from "@blocknote/code-block";
import { getLineDiff } from "@/lib/ai-diff";
import type { DocumentRow, EditorAiAction, PendingAiReview } from "@/lib/types";
import { contentToPlainText } from "@/lib/utils";

// ---------- Types ----------

type EditorPanelProps = {
  document: DocumentRow | null;
  parentDocument?: DocumentRow | null;
  editorAction: EditorAiAction | null;
  onEditorActionApplied: () => void;
  onChangeTitle: (title: string) => Promise<void>;
  onChangeContent: (content: unknown) => void;
  onAskAiFromSelection: (selected: string) => void;
  onCreateVersion: () => Promise<void>;
  onUploadAttachment: (file: File) => Promise<void>;
  onChangeIcon?: (icon: string) => Promise<void>;
  onChangeCover?: (cover: string) => Promise<void>;
  onNavigateToParent?: (id: string) => void;
  onCreateSubPage?: () => Promise<{ id: string; title: string } | null>;
  onUploadFile?: (file: File) => Promise<string>;
  pendingAiReview: PendingAiReview | null;
  onApproveAiReplace: () => void;
  onApproveAiAppend: () => void;
  onApproveAiNewPage: () => void;
  onApproveAiSubPage: () => void;
  onDismissAiReview: () => void;
};

// ---------- Sub-page block ----------

const SubPageNavContext = createContext<(id: string) => void>(() => {});

function SubPageBlockView({ pageId, pageTitle }: { pageId: string; pageTitle: string }) {
  const navigateTo = useContext(SubPageNavContext);

  return (
    <div
      contentEditable={false}
      onClick={() => pageId && navigateTo(pageId)}
      style={{ userSelect: "none" }}
      className="my-0.5 flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2 text-sm text-white/70 transition hover:border-violet-400/30 hover:bg-violet-500/8 hover:text-white"
    >
      <FileText size={14} className="shrink-0 text-violet-400/60" />
      <span>{pageTitle || "Untitled"}</span>
    </div>
  );
}

const SubPageBlock = createReactBlockSpec(
  {
    type: "subpage" as const,
    propSchema: {
      pageId: { default: "" as string },
      pageTitle: { default: "Untitled" as string },
    },
    content: "none",
  },
  {
    render: ({ block }) => <SubPageBlockView pageId={block.props.pageId} pageTitle={block.props.pageTitle} />,
  }
);

const customSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    // Replace default code block with Shiki-powered syntax-highlighted version
    codeBlock: createCodeBlockSpec(codeBlockOptions),
    subpage: SubPageBlock(),
  },
});

type CustomPartialBlock = typeof customSchema.PartialBlock;

type DocWithMeta = DocumentRow & { icon?: string; cover?: string };

// ---------- Constants ----------

const COVER_GRADIENTS = [
  "cover-gradient-1", "cover-gradient-2", "cover-gradient-3", "cover-gradient-4",
  "cover-gradient-5", "cover-gradient-6", "cover-gradient-7", "cover-gradient-8",
];

const EMOJI_PRESETS = [
  "📝", "✨", "💡", "🚀", "🗒️", "📌", "🎯", "🔑", "📊", "💻",
  "🌟", "🎨", "📚", "🔬", "💼", "🎵", "🌿", "🔥", "⚡", "🏆",
];

// ---------- Helpers ----------

function parseInitialContent(content: unknown): CustomPartialBlock[] | undefined {
  if (!content) return undefined;
  if (
    Array.isArray(content) &&
    content.length > 0 &&
    typeof content[0] === "object" &&
    content[0] !== null &&
    "type" in (content[0] as object)
  ) {
    return content as CustomPartialBlock[];
  }
  return undefined;
}

function contentToMarkdown(content: unknown): string {
  return contentToPlainText(content);
}

function isImageFile(file: File) {
  return file.type.startsWith("image/");
}

// ---------- Code block language selector ----------
// Renders inside FormattingToolbar — only visible when cursor is in a code block

const LANGUAGES = Object.entries(codeBlockOptions.supportedLanguages).map(([key, { name }]) => ({ key, name }));

function CodeLanguageSelect() {
  const editor = useBlockNoteEditor();
  const [currentLang, setCurrentLang] = useState("text");
  const [inCodeBlock, setInCodeBlock] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const sync = useCallback(() => {
    try {
      const block = editor.getTextCursorPosition().block;
      if (block.type === "codeBlock") {
        setInCodeBlock(true);
        setCurrentLang((block.props as { language?: string }).language ?? "text");
      } else {
        setInCodeBlock(false);
        setOpen(false);
      }
    } catch {
      setInCodeBlock(false);
      setOpen(false);
    }
  }, [editor]);

  useEditorSelectionChange(sync);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Focus search when opened
  useEffect(() => {
    if (open) setTimeout(() => searchRef.current?.focus(), 10);
  }, [open]);

  const setLanguage = (lang: string) => {
    setCurrentLang(lang);
    setOpen(false);
    setSearch("");
    try {
      const block = editor.getTextCursorPosition().block;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (editor as any).updateBlock(block, { props: { language: lang } });
    } catch {}
  };

  const filtered = search.trim()
    ? LANGUAGES.filter((l) => l.name.toLowerCase().includes(search.toLowerCase()))
    : LANGUAGES;

  const currentName = LANGUAGES.find((l) => l.key === currentLang)?.name ?? currentLang;

  if (!inCodeBlock) return null;

  return (
    <div ref={containerRef} className="relative ml-1">
      {/* Trigger button */}
      <button
        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }}
        className="flex items-center gap-1.5 rounded-lg border border-violet-400/25 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-300 transition hover:border-violet-400/50 hover:bg-violet-500/18 hover:text-violet-200"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
        {currentName}
        <ChevronDown size={11} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {/* Dropdown panel */}
      {open && (
        <div
          className="absolute bottom-full left-0 z-[9999] mb-1.5 w-48 overflow-hidden rounded-xl border border-white/10 bg-[#141620] shadow-2xl shadow-black/60"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Search */}
          <div className="border-b border-white/8 p-2">
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search language…"
              className="w-full rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] text-white/80 outline-none placeholder:text-white/30 focus:bg-white/8"
            />
          </div>

          {/* List */}
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.length === 0 && (
              <p className="px-3 py-2 text-[11px] text-white/30">No results</p>
            )}
            {filtered.map(({ key, name }) => (
              <button
                key={key}
                onMouseDown={(e) => { e.preventDefault(); setLanguage(key); }}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] transition ${
                  key === currentLang
                    ? "bg-violet-500/20 font-semibold text-violet-200"
                    : "text-white/70 hover:bg-white/5 hover:text-white"
                }`}
              >
                {key === currentLang && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />}
                {key !== currentLang && <span className="h-1.5 w-1.5 shrink-0" />}
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Component ----------

export function EditorPanel({
  document,
  parentDocument,
  editorAction,
  onEditorActionApplied,
  onChangeTitle,
  onChangeContent,
  onAskAiFromSelection,
  onCreateVersion,
  onUploadAttachment,
  onChangeIcon,
  onChangeCover,
  onNavigateToParent,
  onCreateSubPage,
  onUploadFile,
  pendingAiReview,
  onApproveAiReplace,
  onApproveAiAppend,
  onApproveAiNewPage,
  onApproveAiSubPage,
  onDismissAiReview,
}: EditorPanelProps) {
  const doc = document as DocWithMeta | null;
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // Keep uploadFile in a ref so it's never stale inside useCreateBlockNote
  const uploadFileRef = useRef(onUploadFile);
  uploadFileRef.current = onUploadFile;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editor = useCreateBlockNote(
    {
      schema: customSchema,
      initialContent: parseInitialContent(doc?.content) as any,
      uploadFile: (file: File) => uploadFileRef.current?.(file) ?? Promise.resolve(""),
    },
    [doc?.id ?? ""]
  );

  const diffLines = useMemo(
    () => (pendingAiReview ? getLineDiff(pendingAiReview.baseContent, pendingAiReview.content) : []),
    [pendingAiReview],
  );

  // Load legacy (string / old block) content after editor mounts
  useEffect(() => {
    if (!editor || !doc?.content) return;
    if (parseInitialContent(doc.content)) return; // already loaded
    const md = contentToMarkdown(doc.content);
    if (!md.trim()) return;
    const blocks = editor.tryParseMarkdownToBlocks(md);
    if (blocks.length > 0) editor.replaceBlocks(editor.document, blocks);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Persist changes
  useEffect(() => {
    const unsub = editor.onChange(() => onChangeContent(editor.document));
    return unsub;
  }, [editor, onChangeContent]);

  // Apply approved AI text
  useEffect(() => {
    if (!editorAction) return;

    const blocks = editor.tryParseMarkdownToBlocks(editorAction.content.trim() ? editorAction.content : " ");

    if (editorAction.mode === "replace") {
      editor.replaceBlocks(editor.document, blocks);
      onEditorActionApplied();
      return;
    }

    const last = editor.document[editor.document.length - 1];
    if (last) {
      editor.insertBlocks(blocks, last, "after");
    } else {
      editor.replaceBlocks(editor.document, blocks);
    }

    onEditorActionApplied();
  }, [editorAction, editor, onEditorActionApplied]);

  const handleAskAi = useCallback(() => {
    const sel = window.getSelection()?.toString().trim();
    if (sel) onAskAiFromSelection(sel);
  }, [onAskAiFromSelection]);

  const insertUploadedBlock = useCallback(async (file: File) => {
    const url = await uploadFileRef.current?.(file);
    if (!url) {
      return;
    }

    const block = isImageFile(file)
      ? ({
          type: "image",
          props: { url, name: file.name },
        } satisfies CustomPartialBlock)
      : ({
          type: "file",
          props: { url, name: file.name },
        } satisfies CustomPartialBlock);

    const currentBlock = editor.getTextCursorPosition().block;
    editor.insertBlocks([block], currentBlock, "after");
  }, [editor]);

  if (!doc) {
    return (
      <section className="flex h-full items-center justify-center bg-[var(--panel-bg)]">
        <div className="flex flex-col items-center gap-3 text-gray-600">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/8 bg-violet-500/8">
            <Type size={22} className="text-violet-500/40" />
          </div>
          <p className="text-sm">Select or create a page to start writing.</p>
        </div>
      </section>
    );
  }

  const hasCover = Boolean(doc.cover);

  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-[var(--panel-bg)]">

      {/* Cover image */}
      {hasCover && (
        <div className="relative shrink-0">
          <div className={`h-44 w-full ${doc.cover}`} style={{ filter: "brightness(0.82)" }} />
          <button
            className="absolute bottom-3 right-4 flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-[11px] text-white/60 backdrop-blur-md transition hover:text-white"
            onClick={() => setShowCoverPicker((v) => !v)}
          >
            <ImagePlus size={12} /> Change cover
          </button>
        </div>
      )}

      {/* Cover picker */}
      {showCoverPicker && (
        <div
          className="absolute left-1/2 z-30 -translate-x-1/2 rounded-2xl border border-white/8 bg-[#141620] p-5 shadow-2xl shadow-black/60"
          style={{ top: hasCover ? "11rem" : "3.5rem" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-gray-600">Cover gradient</p>
          <div className="grid grid-cols-4 gap-2">
            {COVER_GRADIENTS.map((g) => (
              <button
                key={g}
                className={`h-10 w-16 rounded-lg ${g} ring-2 transition ${doc.cover === g ? "ring-violet-400" : "ring-transparent hover:ring-violet-400/60"}`}
                onClick={() => { void onChangeCover?.(g); setShowCoverPicker(false); }}
              />
            ))}
            <button
              className="flex h-10 w-16 items-center justify-center rounded-lg border border-dashed border-white/15 text-gray-600 transition hover:border-violet-400/60 hover:text-violet-400"
              onClick={() => coverInputRef.current?.click()}
            >
              <ImagePlus size={14} />
            </button>
            {hasCover && (
              <button
                className="flex h-10 w-16 items-center justify-center rounded-lg border border-dashed border-rose-400/30 text-[11px] text-rose-400/50 transition hover:border-rose-400 hover:text-rose-400"
                onClick={() => { void onChangeCover?.(""); setShowCoverPicker(false); }}
              >
                Remove
              </button>
            )}
          </div>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              await onUploadAttachment(f);
              setShowCoverPicker(false);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {/* Page Header */}
      <div className="shrink-0 px-14 pt-8 pb-2">
        {/* Breadcrumb — shown when this is a sub-page */}
        {parentDocument && (
          <button
            className="mb-3 flex items-center gap-1 text-[11px] text-gray-500 transition hover:text-gray-300"
            onClick={() => onNavigateToParent?.(parentDocument.id)}
          >
            <ChevronLeft size={13} />
            <span className="truncate">{parentDocument.icon ? `${parentDocument.icon} ` : ""}{parentDocument.title || "Untitled"}</span>
          </button>
        )}
        <div className="mb-4 flex items-start justify-between">
          {/* Emoji icon */}
          <div className="relative">
            <button
              className="group flex h-14 w-14 items-center justify-center rounded-2xl border border-white/8 bg-gradient-to-br from-violet-600/20 to-indigo-600/10 text-3xl shadow-md shadow-violet-900/20 transition hover:from-violet-600/28 hover:to-indigo-600/16"
              onClick={() => { setShowEmojiPicker((v) => !v); setShowCoverPicker(false); }}
            >
              {doc.icon ? (
                <span>{doc.icon}</span>
              ) : (
                <Smile size={24} className="text-violet-400/40 transition group-hover:text-violet-400/80" />
              )}
            </button>
            {showEmojiPicker && (
              <div className="absolute left-0 top-[68px] z-20 rounded-2xl border border-white/8 bg-[#141620] p-4 shadow-2xl shadow-black/50">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-gray-600">Page icon</p>
                <div className="grid grid-cols-10 gap-1">
                  {EMOJI_PRESETS.map((em) => (
                    <button key={em}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-lg transition hover:bg-violet-500/15"
                      onClick={() => { void onChangeIcon?.(em); setShowEmojiPicker(false); }}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                {doc.icon && (
                  <button
                    className="mt-2 w-full rounded-lg px-2 py-1 text-[11px] text-gray-600 transition hover:bg-white/5 hover:text-gray-400"
                    onClick={() => { void onChangeIcon?.(""); setShowEmojiPicker(false); }}
                  >
                    Remove icon
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {!hasCover && (
              <button
                className="flex items-center gap-1.5 rounded-lg border border-white/8 px-3 py-1.5 text-[11px] text-gray-600 transition hover:border-violet-400/40 hover:text-violet-300"
                onClick={() => { setShowCoverPicker((v) => !v); setShowEmojiPicker(false); }}
              >
                <ImagePlus size={12} /> Add cover
              </button>
            )}
            <button
              className="flex items-center gap-1.5 rounded-lg border border-white/8 px-3 py-1.5 text-[11px] text-gray-600 transition hover:border-white/20 hover:text-gray-300"
              onClick={onCreateVersion}
            >
              Save version
            </button>
            <button
              className="flex items-center gap-1.5 rounded-lg border border-white/8 px-3 py-1.5 text-[11px] text-gray-600 transition hover:border-violet-400/40 hover:text-violet-300"
              onClick={handleAskAi}
              title="Ask AI about selection"
            >
              <Sparkles size={12} className="text-violet-400" /> Ask AI
            </button>
            <button
              className="flex items-center gap-1.5 rounded-lg border border-white/8 px-3 py-1.5 text-[11px] text-gray-600 transition hover:border-white/20 hover:text-gray-300"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip size={12} /> Upload
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                await insertUploadedBlock(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {/* Title */}
        <input
          className="w-full bg-transparent text-[2.1rem] font-bold leading-tight tracking-tight text-white outline-none placeholder:text-white/12"
          value={doc.title}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder="Untitled"
        />
      </div>

      {pendingAiReview && (
        <div className="mx-14 mb-5 shrink-0 rounded-[1.75rem] border border-emerald-400/20 bg-[#151924] shadow-2xl shadow-black/30">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/6 px-5 py-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-300/70">AI review</p>
              <h3 className="mt-2 text-lg font-semibold text-white">Approve note changes before anything is written</h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-400">
                Green lines are additions. Red lines are removals. You can replace this page, append the draft,
                or turn the draft into a new page or sub-page.
              </p>
            </div>
            <button
              className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-medium text-gray-400 transition hover:border-white/20 hover:text-white"
              onClick={onDismissAiReview}
            >
              Close review
            </button>
          </div>

          <div className="grid gap-4 px-5 py-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
            <div className="overflow-hidden rounded-2xl border border-white/6 bg-black/20">
              <div className="border-b border-white/6 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-gray-500">
                Proposed update for {pendingAiReview.sourceDocumentTitle || "this page"}
              </div>
              <div className="max-h-72 overflow-y-auto px-4 py-3 font-mono text-xs leading-6 text-gray-300">
                {diffLines.length === 0 ? (
                  <p className="text-gray-500">No text changes to preview.</p>
                ) : (
                  diffLines.map((line, index) => (
                    <div
                      key={`${line.type}-${index}-${line.value}`}
                      className={
                        line.type === "added"
                          ? "rounded-md bg-emerald-500/12 px-2 text-emerald-200"
                          : line.type === "removed"
                            ? "rounded-md bg-rose-500/12 px-2 text-rose-200 line-through"
                            : "px-2 text-gray-500"
                      }
                    >
                      <span className="mr-2 inline-block w-4 text-center">
                        {line.type === "added" ? "+" : line.type === "removed" ? "-" : " "}
                      </span>
                      <span>{line.value || " "}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex min-w-52 flex-col gap-2">
              <button
                className="rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-[#04130c] transition hover:bg-emerald-400"
                onClick={onApproveAiReplace}
              >
                Replace this page
              </button>
              <button
                className="rounded-2xl border border-emerald-400/30 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition hover:border-emerald-300 hover:bg-emerald-500/10"
                onClick={onApproveAiAppend}
              >
                Append to this page
              </button>
              <button
                className="rounded-2xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/5"
                onClick={onApproveAiNewPage}
              >
                Create new page
              </button>
              <button
                className="rounded-2xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/5"
                onClick={onApproveAiSubPage}
              >
                Create sub-page
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BlockNote editor */}
      <SubPageNavContext.Provider value={(id) => onNavigateToParent?.(id)}>
        <div className="bn-custom-wrapper flex-1 overflow-y-auto">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          <BlockNoteView editor={editor as any} theme="dark" className="h-full" slashMenu={false} formattingToolbar={false}>
            {/* Custom formatting toolbar — adds language picker when inside a code block */}
            <FormattingToolbarController
              formattingToolbar={() => (
                <FormattingToolbar>
                  {getFormattingToolbarItems()}
                  <CodeLanguageSelect />
                </FormattingToolbar>
              )}
            />
            <SuggestionMenuController
              triggerCharacter="/"
              getItems={async (query) => {
                const addPageItem = {
                  title: "Add page",
                  subtext: "Create a new sub-page inside this page",
                  onItemClick: () => {
                    void (async () => {
                      const newPage = await onCreateSubPage?.();
                      if (!newPage) return;
                      const newBlock = {
                        type: "subpage" as const,
                        props: { pageId: newPage.id, pageTitle: newPage.title },
                      } satisfies CustomPartialBlock;
                      const lastBlock = editor.document[editor.document.length - 1];
                      if (lastBlock) editor.insertBlocks([newBlock], lastBlock, "after");
                    })();
                  },
                  group: "Pages",
                  icon: <FileText size={18} className="text-violet-400" />,
                  aliases: ["page", "subpage", "new page"],
                };
                const defaultItems = await getDefaultReactSlashMenuItems(editor);
                return filterSuggestionItems([addPageItem, ...defaultItems], query);
              }}
            />
          </BlockNoteView>
        </div>
      </SubPageNavContext.Provider>
    </section>
  );
}

