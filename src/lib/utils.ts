import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function contentToPlainText(content: unknown): string {
  if (!content) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === "string") return block;
        if (!block || typeof block !== "object") return "";
        if ("raw" in block) {
          return String((block as { raw?: unknown }).raw ?? "");
        }
        if (!("content" in block)) return "";
        const value = (block as { content?: unknown }).content;
        if (typeof value === "string") return value;
        if (!Array.isArray(value)) return "";
        return value
          .map((item) => {
            if (typeof item === "string") return item;
            if (item && typeof item === "object" && "text" in item) {
              return String((item as { text?: unknown }).text ?? "");
            }
            return "";
          })
          .join("");
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export function deriveTitleFromText(text: string, fallback = "Untitled"): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").replace(/[\\*_`>#-]/g, "").trim())
    .find(Boolean);

  if (!firstLine) {
    return fallback;
  }

  return firstLine.slice(0, 72);
}
