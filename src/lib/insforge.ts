import { createClient } from "@insforge/sdk";

const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_URL;
const anonKey = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY;

export const isInsforgeConfigured = Boolean(baseUrl && anonKey);

let client: ReturnType<typeof createClient> | null = null;

export function getInsforgeClient() {
  if (!isInsforgeConfigured) {
    return null;
  }

  if (!client) {
    client = createClient({
      baseUrl,
      anonKey,
    });
  }

  return client;
}
