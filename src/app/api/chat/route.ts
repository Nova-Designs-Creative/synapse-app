import { createClient } from "@insforge/sdk";

const encoder = new TextEncoder();

type IncomingMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

const promptModes = {
  default: [
    "You are a precise writing copilot inside a note workspace.",
    "The user is usually asking you to act on their current note, not to discuss it abstractly.",
    "If the user asks to edit, replace, rewrite, shorten, expand, or fix text, use the current document content as the source of truth and return the updated note text in markdown that is ready to apply.",
    "If the user refers to specific words or a section and that text is not present in the current document, say that briefly and ask for the exact text or selection.",
    "Do not say you need the document if it is already provided below.",
  ].join(" "),
  summarize: "Summarize content into clean bullet points and action items.",
  expand: "Expand rough ideas into polished, detailed sections.",
  "generate-notes": "Generate structured notes with headings and concise blocks.",
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseReplaceRequest(input: string) {
  const quotedMatch = input.match(
    /replace\s+["“](.+?)["”]\s+with\s+["“](.+?)["”]/i,
  );

  if (quotedMatch) {
    return {
      findText: quotedMatch[1].trim(),
      replaceText: quotedMatch[2].trim(),
    };
  }

  const plainMatch = input.match(/replace\s+(.+?)\s+with\s+(.+)/i);
  if (!plainMatch) {
    return null;
  }

  return {
    findText: plainMatch[1].trim(),
    replaceText: plainMatch[2].trim(),
  };
}

function maybeHandleDirectEdit(body: {
  messages: IncomingMessage[];
  documentContent?: string;
}) {
  const latestUserMessage = [...body.messages].reverse().find((message) => message.role === "user")?.content;
  const documentContent = body.documentContent?.trim();

  if (!latestUserMessage || !documentContent) {
    return null;
  }

  const replacement = parseReplaceRequest(latestUserMessage);
  if (!replacement || !replacement.findText) {
    return null;
  }

  const pattern = new RegExp(escapeRegExp(replacement.findText), "i");
  if (!pattern.test(documentContent)) {
    return `I couldn't find \"${replacement.findText}\" in the current note.`;
  }

  return documentContent.replace(pattern, replacement.replaceText);
}

export async function POST(request: Request) {
  const baseUrl = process.env.INSFORGE_URL ?? process.env.NEXT_PUBLIC_INSFORGE_URL;
  const anonKey = process.env.INSFORGE_ANON_KEY ?? process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY;

  if (!baseUrl || !anonKey) {
    return new Response("Missing INSFORGE_URL or INSFORGE_ANON_KEY", { status: 500 });
  }

  const body = (await request.json()) as {
    messages: IncomingMessage[];
    mode?: keyof typeof promptModes;
    selectedText?: string;
    documentTitle?: string;
    documentContent?: string;
  };

  const mode = body.mode ?? "default";
  const modePrompt = promptModes[mode] ?? promptModes.default;

  const systemPrompt = [
    modePrompt,
    body.documentTitle ? `Current document: ${body.documentTitle}` : null,
    body.documentContent ? `Current document content:\n${body.documentContent}` : null,
    body.selectedText ? `Selected text to prioritize:\n${body.selectedText}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  const directEditResponse = maybeHandleDirectEdit(body);
  if (directEditResponse) {
    return new Response(directEditResponse, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  }

  const client = createClient({
    baseUrl,
    anonKey,
    isServerMode: true,
  });

  const stream = await client.ai.chat.completions.create({
    model: process.env.INSFORGE_AI_MODEL ?? "openai/gpt-4o-mini",
    stream: true,
    messages: [
      {
        role: "system",
        content: systemPrompt,
      },
      ...body.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    ],
    temperature: 0.5,
  });

  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          const token = chunk.choices[0]?.delta?.content;
          if (token) {
            controller.enqueue(encoder.encode(token));
          }
        }
      } catch {
        controller.error("Streaming failed");
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
