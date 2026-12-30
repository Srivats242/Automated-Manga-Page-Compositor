export function exportSettings(scale: number) {
  if (![1,2,3].includes(scale)) throw new RangeError("Unsupported PNG scale");
  return {
    width: 600, height: 850, pixelRatio: scale, backgroundColor: "#ffffff",
    // html-to-image copies computed layout margins into the root SVG.
    style: { margin: "0", marginInline: "0", boxShadow: "none", outline: "none" },
  };
}

export function pngName(count: number, index: number) {
  if (!Number.isInteger(count) || !Number.isInteger(index) || index < 0 || index >= count)
    throw new RangeError("Unknown page");
  return count === 1 ? "manga-page.png" : "manga-page-" + String(index + 1).padStart(2, "0") + ".png";
}
