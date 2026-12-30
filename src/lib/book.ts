import type { MangaPanel } from "../types/manga";
import type { SpeechBubble } from "../types/speechBubble";

export type Page = { panels: MangaPanel[]; bubbles: SpeechBubble[] };
export const blankPage = (): Page => ({ panels: [], bubbles: [] });
export const MAX_PAGES = 50;
export const MAX_LAYERS = 250;
export const MAX_BYTES = 50 * 1024 * 1024;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
