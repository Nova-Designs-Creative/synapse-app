"use client";

import { useState } from "react";
import { getInsforgeClient } from "@/lib/insforge";

type AuthPanelProps = {
  onAuthed: () => Promise<void>;
};

export function AuthPanel({ onAuthed }: AuthPanelProps) {
  const insforge = getInsforgeClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignup, setIsSignup] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!insforge) {
      setError("Missing InsForge environment variables");
      return;
    }

    setError(null);
    setLoading(true);

    const action = isSignup
      ? insforge.auth.signUp({ email, password })
      : insforge.auth.signInWithPassword({ email, password });

    const { error: authError } = await action;
    setLoading(false);

    if (authError) {
      setError(authError.message ?? "Authentication failed");
      return;
    }

    await onAuthed();
  };

  const oauth = async (provider: "google" | "github") => {
    if (!insforge) {
      setError("Missing InsForge environment variables");
      return;
    }

    const redirectTo = `${window.location.origin}`;
    const { error: oauthError } = await insforge.auth.signInWithOAuth({
      provider,
      redirectTo,
    });

    if (oauthError) {
      setError(oauthError.message ?? "OAuth login failed");
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--background)] p-6">
      {/* Glowing orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[var(--accent)]/10 blur-3xl" />
        <div className="absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-[var(--accent)]/8 blur-3xl" />
      </div>
      <div className="relative w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--editor-bg)] p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] shadow-lg shadow-[var(--accent)]/30">
            <span className="text-sm font-bold text-white">S</span>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Synapse</p>
            <h1 className="text-lg font-bold tracking-tight text-[var(--foreground)]">AI Workspace</h1>
          </div>
        </div>
        <p className="mb-6 text-sm text-[var(--muted)]">Chat, research, and write in one real-time surface.</p>

        <div className="space-y-3">
          <input
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]/50 focus:ring-1 focus:ring-[var(--accent)]/30 transition"
            placeholder="you@company.com"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <input
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]/50 focus:ring-1 focus:ring-[var(--accent)]/30 transition"
            placeholder="Password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          /></div>

        {error ? <p className="mt-3 text-sm text-red-500">{error}</p> : null}

        <button
          className="mt-5 w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[var(--accent)]/25 transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
          onClick={submit}
          disabled={loading || !email || !password}
        >
          {loading ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
        </button>

        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--muted)]">
          <div className="h-px flex-1 bg-[var(--border)]" />
          or continue with
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--foreground)] transition hover:bg-[var(--accent)]/8"
            onClick={() => oauth("google")}
          >
            Google
          </button>
          <button
            className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--foreground)] transition hover:bg-[var(--accent)]/8"
            onClick={() => oauth("github")}
          >
            GitHub
          </button>
        </div>

        <button
          className="mt-4 w-full text-sm text-[var(--muted)] underline-offset-4 hover:text-[var(--foreground)] hover:underline transition"
          onClick={() => setIsSignup((prev) => !prev)}
        >
          {isSignup ? "Have an account? Sign in" : "Need an account? Create one"}
        </button>
      </div>
    </div>
  );
}
