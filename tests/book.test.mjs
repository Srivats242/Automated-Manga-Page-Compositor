import assert from "node:assert/strict";
import test from "node:test";
import { arrange, blankPage, isPage, layouts, MAX_LAYERS, MAX_PAGES, move, parseBook, projectData } from "../src/lib/book.ts";

const bounds = { x: 0, y: 0, width: 100, height: 100 };
const panel = { ...bounds, id: "p", imageX: 0, imageY: 0, imageScale: 1, imageMode: "panel" };
const bubble = { ...bounds, id: "b", fontSize: 18, text: "こんにちは" };
const page = { panels: [panel], bubbles: [bubble] };
const legacy = projectData([page], 0);
const book = projectData([page, blankPage()], 1);
const withPanel = changes => ({ ...page, panels: [{ ...panel, ...changes }] });
const withBubble = changes => ({ ...page, bubbles: [{ ...bubble, ...changes }] });

test("legacy projects round trip without losing lettering", () => {
  assert.equal(legacy.version, 1);
  assert.deepEqual(parseBook(JSON.parse(JSON.stringify(legacy))), { pages: [page], active: 0 });
});

test("multi-page saves restore the open page", () => {
  assert.equal(book.version, 2);
  assert.deepEqual(parseBook(JSON.parse(JSON.stringify(book))), { pages: [page, blankPage()], active: 1 });
});

test("blank pages own their layer arrays", () => {
  const first = blankPage();
  first.panels.push(panel);
  assert.equal(blankPage().panels.length, 0);
});

test("unknown future versions", () => {
  assert.throws(() => parseBook({ ...book, version: 3 }));
});

test("nonstandard page dimensions", () => {
  assert.throws(() => parseBook({ ...legacy, pageWidth: 601 }));
});

test("empty books", () => {
  assert.throws(() => parseBook({ ...book, pages: [] }));
});

test("page limit enforcement", () => {
  assert.throws(() => parseBook({ ...book, pages: Array(MAX_PAGES + 1).fill(page) }));
});

test("fractional active index", () => {
  assert.throws(() => parseBook({ ...book, active: 0.5 }));
});

test("active page outside the book", () => {
  assert.throws(() => parseBook({ ...book, active: 2 }));
});

test("corruption on an inactive page", () => {
  assert.throws(() => parseBook({ ...book, pages: [null, page] }));
});

test("missing legacy dialogue list", () => {
  assert.throws(() => parseBook({ ...legacy, bubbles: undefined }));
});

test("rejection of duplicate identities across layer types", () => {
  assert.equal(isPage(withBubble({ id: panel.id })), false);
});

test("rejection of empty layer identifiers", () => {
  assert.equal(isPage(withPanel({ id: " " })), false);
});

test("rejection of negative canvas offsets", () => {
  assert.equal(isPage(withPanel({ x: -1 })), false);
});

test("rejection of right edge overflow", () => {
  assert.equal(isPage(withPanel({ x: 501 })), false);
});

test("rejection of bottom edge overflow", () => {
  assert.equal(isPage(withBubble({ y: 751 })), false);
});

test("rejection of undersized art panels", () => {
  assert.equal(isPage(withPanel({ height: 49 })), false);
});

test("rejection of undersized dialogue boxes", () => {
  assert.equal(isPage(withBubble({ width: 79 })), false);
});

test("rejection of nonfinite crop coordinates", () => {
  assert.equal(isPage(withPanel({ imageX: Infinity })), false);
});

test("rejection of unbounded artwork zoom", () => {
  assert.equal(isPage(withPanel({ imageScale: 4 })), false);
});

test("rejection of unsupported artwork interaction modes", () => {
  assert.equal(isPage(withPanel({ imageMode: "rotate" })), false);
});

test("rejection of remote artwork exclusion", () => {
  assert.equal(isPage(withPanel({ image: "https://example.org/image.jpg" })), false);
});

test("rejection of SVG exclusion", () => {
  assert.equal(isPage(withPanel({ image: "data:image/svg+xml;base64,QQ==" })), false);
});

test("rejection of malformed image payload", () => {
  assert.equal(isPage(withPanel({ image: "data:image/png;base64,??" })), false);
});

test("rejection of nontext dialogue", () => {
  assert.equal(isPage(withBubble({ text: 123 })), false);
});

test("rejection of invalid typography bounds", () => {
  assert.equal(isPage(withBubble({ fontSize: 49 })), false);
});

test("rejection of unsupported thought shapes", () => {
  assert.equal(isPage(withBubble({ shape: "star" })), false);
});

test("rejection of invalid text alignment", () => {
  assert.equal(isPage(withBubble({ textAlign: "top" })), false);
});

test("rejection of nonboolean style toggles", () => {
  assert.equal(isPage(withBubble({ bold: "false" })), false);
});

test("rejection of invalid tail visibility", () => {
  assert.equal(isPage(withBubble({ showTail: 1 })), false);
});

test("rejection of unsafe border declarations", () => {
  assert.equal(isPage(withBubble({ borderColor: "url(example)" })), false);
});

test("rejection of excessive border thickness", () => {
  assert.equal(isPage(withBubble({ borderWidth: 9 })), false);
});

test("layer count boundary", () => {
  const panels = Array.from({ length: MAX_LAYERS }, (_, i) => ({ ...panel, id: String(i) }));
  assert.ok(isPage({ panels, bubbles: [] }));
  assert.equal(isPage({ panels, bubbles: [bubble] }), false);
});

test("valid edge-aligned layers", () => {
  assert.ok(isPage(withPanel({ x: 500, y: 750 })));
});

test("embedded WebP compatibility", () => {
  assert.ok(isPage(withPanel({ image: "data:image/webp;base64,QUJD" })));
});

test("nonmutating forward reorder", () => {
  const start = Object.freeze(["a", "b", "c"]);
  assert.deepEqual(move(start, 0, 2), ["b", "c", "a"]);
});

test("backward page movement", () => {
  assert.deepEqual(move([1, 2, 3], 2, 0), [3, 1, 2]);
});

test("ignored reorder at stack boundaries", () => {
  const start = [1, 2];
  assert.equal(move(start, 0, -1), start);
  assert.equal(move(start, 1, 2), start);
});

test("every template produces valid uniquely identified panels", () => {
  for (const [name, rows] of Object.entries(layouts)) {
    let next = 0;
    const panels = arrange(rows, () => String(++next));
    assert.ok(isPage({ panels, bubbles: [] }), name);
    assert.equal(panels.length, rows.reduce((n, row) => n + row.length - 1, 0));
  }
});

test("template gutters prevent panel collisions", () => {
  for (const rows of Object.values(layouts)) {
    const panels = arrange(rows, () => "unused");
    panels.forEach((a, i) => {
      for (const b of panels.slice(i + 1)) {
        assert.ok(a.y + a.height + 12 <= b.y || a.x + a.width + 12 <= b.x);
      }
    });
  }
});

test("template margins absorb integer rounding", () => {
  for (const rows of Object.values(layouts)) {
    const panels = arrange(rows, () => "unused");
    assert.equal(panels[0].x, 20);
    assert.equal(panels[0].y, 20);
    assert.equal(Math.max(...panels.map(p => p.x + p.width)), 580);
    assert.equal(Math.max(...panels.map(p => p.y + p.height)), 830);
  }
});

import { exportSettings, pngName } from "../src/lib/export.ts";

test("export resets responsive centering and preserves the logical canvas", () => {
  for (const scale of [1, 2, 3]) {
    const opts = exportSettings(scale);
    assert.equal(opts.style.margin, "0");
    assert.equal(opts.style.marginInline, "0");
    assert.equal(opts.width * opts.pixelRatio, 600 * scale);
    assert.equal(opts.height * opts.pixelRatio, 850 * scale);
  }
  assert.throws(() => exportSettings(0), RangeError);
});

test("export names follow the current page after reordering", () => {
  assert.equal(pngName(1, 0), "manga-page.png");
  assert.equal(pngName(12, 1), "manga-page-02.png");
  assert.equal(pngName(12, 11), "manga-page-12.png");
  assert.throws(() => pngName(2, 2), RangeError);
});

test("editing a restored copy leaves the saved book unchanged", () => {
  const saved = JSON.stringify(book);
  const restored = parseBook(JSON.parse(saved));
  restored.pages[0].bubbles[0].text = "New line";
  restored.pages[0].panels[0].x = 7;
  assert.equal(JSON.stringify(book), saved);
  assert.equal(parseBook(JSON.parse(saved)).pages[0].panels[0].x, 0);
});
