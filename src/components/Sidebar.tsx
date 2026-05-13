"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, FileText, GripVertical, LogOut, Moon, Plus, Search, Sun } from "lucide-react";
import type { DocumentRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type SidebarProps = {
  documents: DocumentRow[];
  activeDocumentId: string | null;
  onCreateDocument: () => Promise<void>;
  onCreateSubPage: (parentId: string) => Promise<void>;
  onSelectDocument: (id: string) => void;
  onReorderDocuments: (reordered: DocumentRow[]) => void;
  onSignOut: () => Promise<void>;
  onToggleTheme: () => void;
  isDark: boolean;
};

type DocTree = DocumentRow & { children: DocTree[] };

function buildTree(docs: DocumentRow[]): DocTree[] {
  const map = new Map<string, DocTree>();
  docs.forEach((d) => map.set(d.id, { ...d, children: [] }));
  const roots: DocTree[] = [];
  docs.forEach((d) => {
    if (d.parent_id && map.has(d.parent_id)) {
      map.get(d.parent_id)!.children.push(map.get(d.id)!);
    } else {
      roots.push(map.get(d.id)!);
    }
  });
  return roots;
}

function TreeNode({
  doc,
  depth,
  activeDocumentId,
  expandedIds,
  onToggle,
  onSelect,
  onCreateSubPage,
  dragOverId,
  dragSrcId,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  doc: DocTree;
  depth: number;
  activeDocumentId: string | null;
  expandedIds: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onCreateSubPage: (parentId: string) => Promise<void>;
  dragOverId: string | null;
  dragSrcId: React.MutableRefObject<string | null>;
  onDragStart: (id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDrop: (targetId: string) => void;
  onDragEnd: () => void;
}) {
  const isActive = activeDocumentId === doc.id;
  const isExpanded = expandedIds.has(doc.id);
  const hasChildren = doc.children.length > 0;
  const isDragOver = dragOverId === doc.id;

  return (
    <div>
      <div
        draggable
        onDragStart={() => onDragStart(doc.id)}
        onDragOver={(e) => onDragOver(e, doc.id)}
        onDrop={() => onDrop(doc.id)}
        onDragEnd={onDragEnd}
        style={{ paddingLeft: `${depth * 12}px` }}
        className={cn(
          "group relative flex items-center gap-1 rounded-lg px-1.5 py-1 transition select-none",
          isActive ? "bg-violet-100 dark:bg-violet-500/15" : "hover:bg-black/5 dark:hover:bg-white/6",
          isDragOver && "border-t-2 border-[var(--accent)]",
        )}
      >
        {/* Drag handle */}
        <span className="flex shrink-0 cursor-grab items-center text-gray-300 opacity-0 group-hover:opacity-100 active:cursor-grabbing dark:text-gray-600">
          <GripVertical size={12} />
        </span>

        {/* Expand chevron */}
        <button
          className={cn(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded text-gray-400 transition dark:text-gray-600",
            hasChildren ? "hover:text-gray-600 dark:hover:text-gray-400" : "opacity-0 pointer-events-none",
          )}
          onClick={(e) => { e.stopPropagation(); onToggle(doc.id); }}
        >
          <ChevronRight
            size={12}
            className={cn("transition-transform duration-150", isExpanded && "rotate-90")}
          />
        </button>

        {/* Page button */}
        <button
          className="flex flex-1 items-center gap-2 overflow-hidden text-left"
          onClick={() => onSelect(doc.id)}
        >
          {doc.icon ? (
            <span className="shrink-0 text-sm leading-none">{doc.icon}</span>
          ) : (
            <FileText size={13} className={isActive ? "text-[var(--accent)]" : "text-gray-400 dark:text-gray-500"} />
          )}
          <span
            className={cn(
              "truncate text-xs font-medium",
              isActive ? "text-gray-900 dark:text-gray-100" : "text-gray-600 dark:text-gray-400",
            )}
          >
            {doc.title || "Untitled"}
          </span>
        </button>

        {/* Add sub-page button — shows on hover */}
        <button
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-400 opacity-0 transition hover:bg-violet-500/15 hover:text-violet-400 group-hover:opacity-100 dark:text-gray-600"
          title="Add sub-page"
          onClick={(e) => { e.stopPropagation(); void onCreateSubPage(doc.id); }}
        >
          <Plus size={11} />
        </button>

        {/* Active indicator bar */}
        {isActive && (
          <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-[var(--accent)]" />
        )}
      </div>

      {/* Children */}
      {isExpanded && hasChildren && (
        <div className="relative ml-[18px] border-l border-black/8 dark:border-white/6">
          {doc.children.map((child) => (
            <TreeNode
              key={child.id}
              doc={child}
              depth={depth + 1}
              activeDocumentId={activeDocumentId}
              expandedIds={expandedIds}
              onToggle={onToggle}
              onSelect={onSelect}
              onCreateSubPage={onCreateSubPage}
              dragOverId={dragOverId}
              dragSrcId={dragSrcId}
              onDragStart={onDragStart}
              onDragOver={onDragOver}
              onDrop={onDrop}
              onDragEnd={onDragEnd}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function Sidebar({
  documents,
  activeDocumentId,
  onCreateDocument,
  onCreateSubPage,
  onSelectDocument,
  onReorderDocuments,
  onSignOut,
  onToggleTheme,
  isDark,
}: SidebarProps) {
  const [search, setSearch] = useState("");
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const dragSrcId = useRef<string | null>(null);

  // Auto-expand parent when a sub-page becomes active
  useEffect(() => {
    const active = documents.find((d) => d.id === activeDocumentId);
    if (active?.parent_id) {
      setExpandedIds((prev) => new Set([...prev, active.parent_id!]));
    }
  }, [activeDocumentId, documents]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filtered = search.trim()
    ? documents.filter((d) => d.title.toLowerCase().includes(search.trim().toLowerCase()))
    : null; // null means show tree

  const tree = buildTree(documents);

  const handleDragStart = (id: string) => { dragSrcId.current = id; };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (dragSrcId.current !== id) setDragOverId(id);
  };

  const handleDrop = (targetId: string) => {
    const srcId = dragSrcId.current;
    if (!srcId || srcId === targetId) { setDragOverId(null); return; }
    const next = [...documents];
    const srcIdx = next.findIndex((d) => d.id === srcId);
    const tgtIdx = next.findIndex((d) => d.id === targetId);
    if (srcIdx < 0 || tgtIdx < 0) { setDragOverId(null); return; }
    const [removed] = next.splice(srcIdx, 1);
    next.splice(tgtIdx, 0, removed);
    onReorderDocuments(next);
    setDragOverId(null);
    dragSrcId.current = null;
  };

  const handleDragEnd = () => { setDragOverId(null); dragSrcId.current = null; };

  return (
    <aside className="flex h-full w-full flex-col border-r border-black/8 bg-[var(--panel-bg)] dark:border-white/6">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] shadow-lg shadow-violet-400/30">
            <span className="text-xs font-bold text-white">S</span>
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-gray-900 dark:text-gray-100">Synapse</p>
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Workspace</p>
          </div>
        </div>
        <button
          className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition hover:bg-black/5 hover:text-gray-600 dark:hover:bg-white/8 dark:hover:text-gray-300"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="flex items-center gap-2 rounded-lg border border-black/8 bg-black/3 px-3 py-1.5 dark:border-white/8 dark:bg-white/5">
          <Search size={12} className="shrink-0 text-gray-400" />
          <input
            className="w-full bg-transparent text-xs text-gray-700 outline-none placeholder:text-gray-400 dark:text-gray-300 dark:placeholder:text-gray-600"
            placeholder="Search pages..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* New page */}
      <div className="px-3 pb-3">
        <button
          className="flex w-full items-center gap-2 rounded-lg border border-black/8 px-3 py-2 text-xs font-medium text-gray-700 transition hover:border-violet-300 hover:bg-violet-50 dark:border-white/8 dark:text-gray-300 dark:hover:border-violet-500/40 dark:hover:bg-violet-500/10"
          onClick={onCreateDocument}
        >
          <Plus size={13} className="text-[var(--accent)]" />
          New page
        </button>
      </div>

      <p className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-400 dark:text-gray-600">Pages</p>

      {/* Document list / tree */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {filtered !== null ? (
          /* Flat search results */
          filtered.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-gray-400 dark:text-gray-600">No results.</p>
          ) : (
            filtered.map((doc) => {
              const isActive = activeDocumentId === doc.id;
              return (
                <div
                  key={doc.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1.5 transition cursor-pointer select-none",
                    isActive ? "bg-violet-100 dark:bg-violet-500/15" : "hover:bg-black/5 dark:hover:bg-white/6",
                  )}
                  onClick={() => onSelectDocument(doc.id)}
                >
                  {doc.icon ? (
                    <span className="text-sm">{doc.icon}</span>
                  ) : (
                    <FileText size={13} className={isActive ? "text-[var(--accent)]" : "text-gray-400"} />
                  )}
                  <span className={cn("truncate text-xs font-medium", isActive ? "text-gray-900 dark:text-gray-100" : "text-gray-600 dark:text-gray-400")}>
                    {doc.title || "Untitled"}
                  </span>
                </div>
              );
            })
          )
        ) : (
          /* Tree view */
          tree.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-gray-400 dark:text-gray-600">No pages yet.</p>
          ) : (
            tree.map((doc) => (
              <TreeNode
                key={doc.id}
                doc={doc}
                depth={0}
                activeDocumentId={activeDocumentId}
                expandedIds={expandedIds}
                onToggle={toggleExpand}
                onSelect={onSelectDocument}
                onCreateSubPage={onCreateSubPage}
                dragOverId={dragOverId}
                dragSrcId={dragSrcId}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onDragEnd={handleDragEnd}
              />
            ))
          )
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-black/8 px-3 py-3 dark:border-white/6">
        <button
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-gray-400 transition hover:bg-black/5 hover:text-gray-600 dark:hover:bg-white/6 dark:hover:text-gray-300"
          onClick={onSignOut}
        >
          <LogOut size={13} />
          Sign out
        </button>
      </div>
    </aside>
  );
}

