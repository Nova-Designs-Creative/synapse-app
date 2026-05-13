# Synapse App

A full-stack SaaS workspace built with Next.js App Router and InsForge/Supabase primitives.

## Features

- Resizable split-screen layout
- Left panel: ChatGPT-style AI chat with streaming responses
- Right panel: Notion-like block editor with slash commands
- Sidebar page management
- Email/password + OAuth authentication (Google/GitHub)
- Real-time-feel autosave for titles/content
- Version snapshots for documents
- File uploads to private storage bucket
- Dark mode and loading skeletons

## Tech Stack

- Next.js 16 (App Router)
- Tailwind CSS 4
- InsForge SDK (`@insforge/sdk`) for auth/database/storage/AI
- BlockNote editor for rich, block-based editing
- react-resizable-panels for split layout

## Environment

Copy `.env.example` to `.env.local` and fill values:

```bash
cp .env.example .env.local
```

Required values:

- `NEXT_PUBLIC_INSFORGE_URL`
- `NEXT_PUBLIC_INSFORGE_ANON_KEY`
- `INSFORGE_URL`
- `INSFORGE_ANON_KEY`
- `INSFORGE_AI_MODEL` (optional, defaults to `openai/gpt-4o-mini`)

## Local Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Backend Setup (already applied in this workspace)

From the repository root:

```bash
npx @insforge/cli db import schema.sql
npx @insforge/cli storage create-bucket documents --private
```

## Folder Structure

- `src/app/api/chat/route.ts`: streaming AI endpoint
- `src/app/actions.ts`: server actions for quick prompt shaping
- `src/components/AppShell.tsx`: app state and integration layer
- `src/components/ChatPanel.tsx`: chat UI and quick actions
- `src/components/EditorPanel.tsx`: block editor UI
- `src/components/Sidebar.tsx`: document navigation
- `src/lib/insforge.ts`: InsForge client

