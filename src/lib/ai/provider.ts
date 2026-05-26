import { createOpenRouter } from "@openrouter/ai-sdk-provider";

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
});

export const DEFAULT_CHAT_MODEL =
  process.env.OPENROUTER_MODEL ?? "anthropic/claude-sonnet-4.5";

export const TITLE_MODEL = "anthropic/claude-sonnet-4.5";

export const CHAT_MODELS = [
  { id: "anthropic/claude-sonnet-4.5", label: "Claude Sonnet 4.5" },
  { id: "anthropic/claude-opus-4.6", label: "Claude Opus 4.6" },
  { id: "openai/gpt-5.1", label: "GPT-5.1" },
] as const;

export function chatModel(modelId: string = DEFAULT_CHAT_MODEL) {
  return openrouter.chat(modelId);
}

export function titleModel() {
  return openrouter.chat(TITLE_MODEL);
}
