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

function within(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

function rectangle(item: Record<string, unknown>, width: number, height: number) {
  return typeof item.id === "string" && !!item.id.trim() &&
    within(item.width, width, 600) && within(item.height, height, 850) &&
    within(item.x, 0, 600 - item.width) && within(item.y, 0, 850 - item.height);
}

function isPanel(item: unknown): item is MangaPanel {
  return object(item) && rectangle(item, 50, 50) &&
    within(item.imageScale, 1, 3) && within(item.imageX, -600, 600) &&
    within(item.imageY, -850, 850) &&
    (item.imageMode === "panel" || item.imageMode === "artwork") &&
    (item.image === undefined || (typeof item.image === "string" &&
      /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(item.image)));
}

function isBubble(item: unknown): item is SpeechBubble {
  if (!object(item) || !rectangle(item, 80, 60)) return false;
  const { shape, textAlign, borderColor, borderWidth } = item;
  return typeof item.text === "string" && within(item.fontSize, 10, 48) &&
    [item.bold, item.italic, item.showTail].every(v => v === undefined || typeof v === "boolean") &&
    (shape === undefined || shape === "oval" || shape === "rectangle" || shape === "thought") &&
    (textAlign === undefined || textAlign === "left" || textAlign === "right" || textAlign === "center") &&
    (borderWidth === undefined || within(borderWidth, 1, 8)) &&
    (borderColor === undefined || (typeof borderColor === "string" && /^#[0-9a-f]{6}$/i.test(borderColor)));
}

export function isPage(value: unknown): value is Page {
  if (!object(value)) return false;
  const { panels, bubbles } = value;
  if (!Array.isArray(panels) || !Array.isArray(bubbles) ||
      panels.length + bubbles.length > MAX_LAYERS ||
      !panels.every(isPanel) || !bubbles.every(isBubble)) return false;
  const ids = [...panels, ...bubbles].map(layer => layer.id);
  return new Set(ids).size === ids.length;
}

export function parseBook(raw: unknown): { pages: Page[]; active: number } {
  if (!object(raw) || raw.pageWidth !== 600 || raw.pageHeight !== 850)
    throw new Error("Expected a 600 by 850 project.");
  if (raw.version === 1 && isPage(raw))
    return { pages: [{ panels: raw.panels, bubbles: raw.bubbles }], active: 0 };
  const { pages, active } = raw;
  if (raw.version !== 2 || !Array.isArray(pages) || !pages.length ||
      pages.length > MAX_PAGES || !pages.every(isPage) ||
      !within(active, 0, pages.length - 1) || !Number.isInteger(active))
    throw new Error("Invalid pages or unsupported project version.");
  return { pages, active };
}

export function projectData(pages: Page[], active: number) {
  const size = { pageWidth: 600, pageHeight: 850 };
  return pages.length === 1
    ? { version: 1, ...size, panels: pages[0].panels, bubbles: pages[0].bubbles }
    : { version: 2, ...size, pages, active };
}

export function move<T>(items: T[], from: number, to: number): T[] {
  if (from === to || !Number.isInteger(from) || !Number.isInteger(to) ||
      from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const result = items.slice();
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}


type Row = [height: number, ...widths: number[]];

export function arrange(rows: Row[], id: () => string): MangaPanel[] {
  const gap = 12;
  const sum = (weights: number[]) => weights.reduce((total, n) => total + n, 0);
  const heightUnits = sum(rows.map(row => row[0]));
  const available = 850 - 40 - gap * (rows.length - 1);
  let y = 20;
  return rows.flatMap(([weight, ...widths], row) => {
    const height = row === rows.length - 1 ? 830 - y : Math.round(available * weight / heightUnits);
    let x = 20;
    const panels = widths.map((w, col) => {
      const width = col === widths.length - 1 ? 580 - x :
        Math.round((560 - gap * (widths.length - 1)) * w / sum(widths));
      const panel: MangaPanel = {
        id: id(), x, y, width, height, imageMode: "panel",
        imageX: 0, imageY: 0, imageScale: 1,
      };
      x += width + gap;
      return panel;
    });
    y += height + gap;
    return panels;
  });
}

export const layouts: Record<string, Row[]> = {
  "Splash": [[1, 1]],
  "Two beats": [[1, 1], [1, 1]],
  "Parallel views": [[1, 1, 1]],
  "Daily strip": [[1, 1], [1, 1], [1, 1]],
  "Four squares": [[1, 1, 1], [1, 1, 1]],
  "Yonkoma": [[1, 1], [1, 1], [1, 1], [1, 1]],
  "Six beats": [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
  "Opening scene": [[2, 1], [1, 1, 1]],
  "Final reveal": [[1, 1, 1], [2, 1]],
  "Conversation": [[1, 1], [2, 1, 1], [1, 1]],
  "Reaction shot": [[1, 2, 1], [1, 1, 2], [1, 1]],
  "Chase": [[1, 1, 1, 1], [2, 1], [1, 1, 1]],
  "Nine frames": [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]],
};
