export function LoadingSkeleton() {
  return (
    <div className="grid h-screen w-full grid-cols-12 bg-[var(--background)]">
      <div className="col-span-12 animate-pulse border-r border-[var(--border)] bg-[var(--sidebar-bg)] md:col-span-2" />
      <div className="col-span-12 animate-pulse border-r border-[var(--border)] bg-[var(--editor-bg)] md:col-span-5" />
      <div className="col-span-12 animate-pulse bg-[var(--editor-bg)] md:col-span-5" />
    </div>
  );
}
