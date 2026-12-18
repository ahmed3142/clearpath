import type { Reader } from "@/lib/api/extract";

/** The reader behind POST /v1/extract, as a name inside a sentence. */
export const READER_NAMES: Readonly<Record<Reader, string>> = {
  claude: "Claude (Anthropic)",
  openai: "OpenAI",
  local: "the offline reader, without AI",
};
