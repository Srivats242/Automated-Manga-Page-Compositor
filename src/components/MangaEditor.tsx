"use client";

import { toPng } from "html-to-image";
import { useRef, useState } from "react";
import type { MangaPanel as MangaPanelType } from "../types/manga";
import MangaPanel from "./MangaPanel";
import type { SpeechBubble as SpeechBubbleType } from "../types/speechBubble";
import SpeechBubble from "./SpeechBubble";

import { arrange, layouts, MAX_LAYERS, MAX_BYTES, move, MAX_PAGES, blankPage, parseBook, projectData, type Page } from "../lib/book";

const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 850;
const MIN_SIZE = 50;

type EditorSnapshot = {
  panels: MangaPanelType[];
  bubbles: SpeechBubbleType[];
};

const MAX_HISTORY = 30;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}


function clampRound(value: number, min: number, max: number) {
  return Math.round(clamp(value, min, max));
}


function constrainArtwork(panel: MangaPanelType): MangaPanelType {
  if (!panel.image) return panel;

  const scale = clamp(panel.imageScale, 1, 3);

  const maxX = (panel.width * (scale - 1)) / 2;
  const maxY = (panel.height * (scale - 1)) / 2;

  return {
    ...panel,
    imageScale: scale,
    imageX: clampRound(panel.imageX, -maxX, maxX),
    imageY: clampRound(panel.imageY, -maxY, maxY),
  };
}

export default function MangaEditor() {
  const [pages, setPages] = useState<Page[]>(() => [blankPage()]);
  const [active, setActive] = useState(0);
  const [panels, setPanels] = useState<MangaPanelType[]>([]);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const pendingImage = useRef<FileReader | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const mangaPageRef = useRef<HTMLDivElement>(null);
  const [resolution, setResolution] = useState(1);
  const [isExporting, setIsExporting] = useState(false);

  const [bubbles, setBubbles] = useState<SpeechBubbleType[]>([]);
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);

  const [past, setPast] = useState<EditorSnapshot[]>([]);
  const [future, setFuture] = useState<EditorSnapshot[]>([]);
  const dialogueHistoryRecorded = useRef(false);
  const numericHistoryRecorded = useRef(false);

  const selectedBubble = bubbles.find(
    (bubble) => bubble.id === selectedBubbleId
  );

  const selectedPanel = panels.find(
    (panel) => panel.id === selectedPanelId
  );

  const maxImageX = selectedPanel
  ? (selectedPanel.width * (selectedPanel.imageScale - 1)) / 2
  : 0;

  const maxImageY = selectedPanel
    ? (selectedPanel.height * (selectedPanel.imageScale - 1)) / 2
    : 0;
  
  function recordHistory() {
    const snapshot: EditorSnapshot = {
      panels,
      bubbles,
    };

    setPast((current) => [
      ...current.slice(-(MAX_HISTORY - 1)),
      snapshot,
    ]);

    setFuture([]);
  }


function undo() {
  if (past.length === 0) return;

  const previous = past[past.length - 1];

  setFuture((current) => [
    {
      panels,
      bubbles,
    },
    ...current,
  ]);

  setPanels(previous.panels);
  setBubbles(previous.bubbles);
  setPast((current) => current.slice(0, -1));

  setSelectedPanelId(null);
  setSelectedBubbleId(null);
  dialogueHistoryRecorded.current = false;
  numericHistoryRecorded.current = false;
}

  function redo() {
    if (future.length === 0) return;

    const next = future[0];

    setPast((current) => [
      ...current.slice(-(MAX_HISTORY - 1)),
      {
        panels,
        bubbles,
      },
    ]);

    setPanels(next.panels);
    setBubbles(next.bubbles);
    setFuture((current) => current.slice(1));

    setSelectedPanelId(null);
    setSelectedBubbleId(null);
    dialogueHistoryRecorded.current = false;
    numericHistoryRecorded.current = false;
  }

  function layerLimit() {
    if (panels.length + bubbles.length < MAX_LAYERS) return false;
    alert("Page full. Add a new page to keep editing.");
    return true;
  }

  const layerIndex = selectedBubble
    ? bubbles.findIndex(item => item.id === selectedBubble.id)
    : panels.findIndex(item => item.id === selectedPanelId);
  const lastLayer = (selectedBubble ? bubbles : panels).length - 1;

  function reorder(index: number) {
    if (layerIndex < 0 || layerIndex === index) return;
    recordHistory();
    if (selectedBubble) setBubbles(move(bubbles, layerIndex, index));
    else setPanels(move(panels, layerIndex, index));
  }

  function addPanel() {
    if (layerLimit()) return;
    recordHistory();

    const newPanel: MangaPanelType = {
      id: crypto.randomUUID(),
      x: 50,
      y: 50,
      width: 250,
      height: 180,
      imageX: 0,
      imageY: 0,
      imageScale: 1,
      imageMode: "panel",
    };

    setPanels((current) => [...current, newPanel]);
    setSelectedPanelId(newPanel.id);
    setSelectedBubbleId(null);
  }

  function updatePanel(
    id: string,
    changes: Partial<MangaPanelType>
  ) {
    setPanels((current) =>
      current.map((panel) => {
        if (panel.id !== id) return panel;

        const updated = { ...panel, ...changes };

        const width = clampRound(updated.width, MIN_SIZE, PAGE_WIDTH);
        const height = clampRound(updated.height, MIN_SIZE, PAGE_HEIGHT);
        const x = clampRound(updated.x, 0, PAGE_WIDTH - width);
        const y = clampRound(updated.y, 0, PAGE_HEIGHT - height);

        return constrainArtwork({
          ...updated,
          x,
          y,
          width,
          height,
        });
      })
    );
  }

  function movePanel(id: string, x: number, y: number) {
    updatePanel(id, { x, y });
  }

  function moveArtwork(id: string, x: number, y: number) {
    updatePanel(id, { imageX: x, imageY: y });
  }

  function resizePanel(
    id: string,
    width: number,
    height: number
  ) {
    setPanels((current) =>
      current.map((panel) => {
        if (panel.id !== id) return panel;

        const updated = {
          ...panel,
          width: clampRound(
            width,
            MIN_SIZE,
            PAGE_WIDTH - panel.x
          ),
          height: clampRound(
            height,
            MIN_SIZE,
            PAGE_HEIGHT - panel.y
          ),
        };

        return constrainArtwork(updated);
      })
    );
  }

  function deletePanel() {
    if (!selectedPanelId) return;

    recordHistory();
    setPanels((current) =>
      current.filter((panel) => panel.id !== selectedPanelId)
    );

    setSelectedPanelId(null);
  }

  function duplicatePanel() {
    if (layerLimit()) return;
    if (!selectedPanel) return;

    recordHistory();

    const copy: MangaPanelType = {
      ...selectedPanel,
      id: crypto.randomUUID(),
      x: Math.min(
        selectedPanel.x + 20,
        PAGE_WIDTH - selectedPanel.width
      ),
      y: Math.min(
        selectedPanel.y + 20,
        PAGE_HEIGHT - selectedPanel.height
      ),
    };

    setPanels((current) => [...current, copy]);
    setSelectedPanelId(copy.id);
  }

  function uploadImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !selectedPanelId) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      alert("Please upload a PNG, JPG, or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      event.target.value = "";
      return alert("Choose artwork up to 10 MiB.");
    }
    const panelId = selectedPanelId;
    pendingImage.current?.abort();
    const reader = new FileReader();
    pendingImage.current = reader;
    recordHistory();

    reader.onerror = () => alert("Artwork could not be read.");
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updatePanel(panelId, {
          image: reader.result,
          imageX: 0,
          imageY: 0,
          imageScale: 1,
          imageMode: "artwork",
        });
      }
    };

    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function removeImage() {
    if (!selectedPanelId) return;

    recordHistory();
    updatePanel(selectedPanelId, {
      image: undefined,
      imageX: 0,
      imageY: 0,
      imageScale: 1,
      imageMode: "panel",
    });
  }

  function resetCrop() {
    if (!selectedPanelId) return;

    recordHistory();
    updatePanel(selectedPanelId, {
      imageX: 0,
      imageY: 0,
      imageScale: 1,
    });
  }
  
  function addBubble() {
    if (layerLimit()) return;
    recordHistory();

    const bubble: SpeechBubbleType = {
      id: crypto.randomUUID(),
      x: 100,
      y: 100,
      width: 180,
      height: 110,
      text: "Your dialogue here",
      fontSize: 18,
      shape: "oval",
      showTail: false,
      textAlign: "center",
      bold: false,
      italic: false,
      borderWidth: 2,
      borderColor: "#000000",
    };

    setBubbles((current) => [...current, bubble]);
    setSelectedBubbleId(bubble.id);
    setSelectedPanelId(null);
  }

  function updateBubble(
    id: string,
    changes: Partial<SpeechBubbleType>
  ) {
    setBubbles((current) =>
      current.map((bubble) => {
        if (bubble.id !== id) return bubble;

        const updated = { ...bubble, ...changes };

        const width = clampRound(updated.width, 80, PAGE_WIDTH);
        const height = clampRound(updated.height, 60, PAGE_HEIGHT);

        return {
          ...updated,
          width,
          height,
          x: clampRound(updated.x, 0, PAGE_WIDTH - width),
          y: clampRound(updated.y, 0, PAGE_HEIGHT - height),
          fontSize: clampRound(updated.fontSize, 10, 48),
          borderWidth: clampRound(updated.borderWidth ?? 2, 1, 8),
        };
      })
    );
  }

  function editBubble(
    id: string,
    changes: Partial<SpeechBubbleType>
  ) {
    const bubble = bubbles.find((item) => item.id === id);

    if (!bubble) return;

    const hasChanges = Object.entries(changes).some(
      ([key, value]) =>
        bubble[key as keyof SpeechBubbleType] !== value
    );

    if (!hasChanges) return;

    recordHistory();
    updateBubble(id, changes);
  }

  function startDialogueEdit() {
  if (dialogueHistoryRecorded.current) return;

  recordHistory();
  dialogueHistoryRecorded.current = true;
  }

  function startNumericEdit() {
  if (numericHistoryRecorded.current) return;

  recordHistory();
  numericHistoryRecorded.current = true;
  }

  function finishNumericEdit() {
    numericHistoryRecorded.current = false;
  }

  function moveBubble(id: string, x: number, y: number) {
    updateBubble(id, { x, y });
  }

  function resizeBubble(
    id: string,
    width: number,
    height: number
  ) {
    setBubbles((current) =>
      current.map((bubble) => {
        if (bubble.id !== id) return bubble;

        return {
          ...bubble,
          width: clampRound(width, 80, PAGE_WIDTH - bubble.x),
          height: clampRound(height, 60, PAGE_HEIGHT - bubble.y),
        };
      })
    );
  }

  function deleteBubble() {
    if (!selectedBubbleId) return;

    recordHistory();

    setBubbles((current) =>
      current.filter((bubble) => bubble.id !== selectedBubbleId)
    );

    setSelectedBubbleId(null);
  }

  function duplicateBubble() {
    if (layerLimit()) return;
    if (!selectedBubble) return;

    recordHistory();
    const copy: SpeechBubbleType = {
      ...selectedBubble,
      id: crypto.randomUUID(),
      x: Math.min(
        selectedBubble.x + 20,
        PAGE_WIDTH - selectedBubble.width
      ),
      y: Math.min(
        selectedBubble.y + 20,
        PAGE_HEIGHT - selectedBubble.height
      ),
    };

    setBubbles((current) => [...current, copy]);
    setSelectedBubbleId(copy.id);
    setSelectedPanelId(null);
  }
  
  function resetBubbleStyling() {
    if (!selectedBubbleId) return;

    editBubble(selectedBubbleId, {
      shape: "oval",
      showTail: false,
      textAlign: "center",
      bold: false,
      italic: false,
      borderWidth: 2,
      borderColor: "#000000",
    });
  }

  function clearPage() {
    const confirmed = window.confirm(
      "Clear the entire manga page? This will remove all panels and speech bubbles."
    );

  if (!confirmed) return;
  
  if (panels.length === 0 && bubbles.length === 0) return;
    recordHistory();

    setPanels([]);
    setBubbles([]);
    setSelectedPanelId(null);
    setSelectedBubbleId(null);
  }


  const book = pages.map((page, index) => index === active ? { panels, bubbles } : page);

  function openPage(next: Page[], index: number) {
    pendingImage.current?.abort();
    setPages(next);
    setActive(index);
    setPanels(next[index].panels);
    setBubbles(next[index].bubbles);
    setPast([]);
    setFuture([]);
    setSelectedPanelId(null);
    setSelectedBubbleId(null);
    dialogueHistoryRecorded.current = false;
    numericHistoryRecorded.current = false;
  }

  function saveProject() {
    const project = projectData(book, active);

    const json = JSON.stringify(project, null, 2);

    const blob = new Blob([json], {
      type: "application/json",
    });

    if (blob.size > MAX_BYTES) return alert("Project exceeds 50 MiB. Reduce the artwork size before saving.");
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "manga-project.json";
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }


  async function loadProject(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    // Allow the same project file to be selected again.
    event.target.value = "";

    try {
      if (file.size > MAX_BYTES) return alert("Choose a project up to 50 MiB.");
      const text = await file.text();
      const project: unknown = JSON.parse(text);

      const next = parseBook(project);
      if (window.confirm("Replace the open project with this file?")) {
        openPage(next.pages, next.active);
      }
    } catch (error) {
      console.error("Failed to load manga project:", error);
      alert("Unable to read the project file. Please select a valid JSON file.");
    }
  }


  
  async function exportPage() {
    if (!mangaPageRef.current || isExporting) return;

    setIsExporting(true);

    try {
      // Wait for React to hide selection outlines and handles.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      const dataUrl = await toPng(mangaPageRef.current, {
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        pixelRatio: resolution,
        filter: node => !(node instanceof Element && node.hasAttribute("data-editor-only")),
        backgroundColor: "#ffffff",
      });

      const link = document.createElement("a");
      link.download = book.length === 1 ? "manga-page.png" : "manga-page-" + String(active + 1).padStart(2, "0") + ".png";
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Failed to export manga page:", error);
      alert("Unable to export the manga page.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <main onKeyDown={event => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement || isExporting || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "escape") {
        setSelectedPanelId(null);
        setSelectedBubbleId(null);
      }
      if (key === "delete" && !event.repeat) {
        if (selectedBubble) deleteBubble();
        else if (selectedPanel) deletePanel();
      }
      if (event.ctrlKey || event.metaKey) {
        if (key === "z" || key === "y") {
          event.preventDefault();
          if (key === "y" || event.shiftKey) redo();
          else undo();
        }
        return;
      }
      const item = selectedBubble ?? selectedPanel;
      if (item && ["ArrowUp", "ArrowDown", "ArrowRight", "ArrowLeft"].includes(event.key)) {
        event.preventDefault();
        if (!event.repeat) recordHistory();
        const step = event.shiftKey ? 10 : 1;
        const x = item.x + (key === "arrowleft" ? -step : key === "arrowright" ? step : 0);
        const y = item.y + (key === "arrowup" ? -step : key === "arrowdown" ? step : 0);
        if (selectedBubble) moveBubble(item.id, x, y);
        else movePanel(item.id, x, y);
      }
    }} inert={isExporting} aria-busy={isExporting} className="min-h-screen bg-zinc-900 text-white">
      <header className="flex min-h-16 flex-wrap gap-3 py-3 items-center justify-between border-b border-zinc-700 px-6">
        <h1 className="text-xl font-bold">
          Manga Compositor
        </h1>

        
      <div className="flex flex-wrap gap-2">

        <button
          onClick={undo}
          disabled={past.length === 0}
          className="rounded bg-zinc-600 px-4 py-2 font-medium text-white hover:bg-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Undo
        </button>

        <button
          onClick={redo}
          disabled={future.length === 0}
          className="rounded bg-zinc-600 px-4 py-2 font-medium text-white hover:bg-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Redo
        </button>

        <button
          onClick={addPanel}
          className="rounded bg-white px-4 py-2 font-medium text-black hover:bg-zinc-200"
        >
          Add Panel
        </button>

        <button
          onClick={addBubble}
          className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
        >
          Add Speech Bubble
        </button>
        <select aria-label="PNG resolution" className="rounded bg-zinc-800 px-2" value={resolution}
          onChange={e => setResolution(Number(e.target.value))}>
          <option value={1}>600 × 850</option>
          <option value={2}>1200 × 1700</option>
          <option value={3}>1800 × 2550</option>
        </select>
        <button
          onClick={exportPage}
          disabled={isExporting}
          className="rounded bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {isExporting ? "Exporting..." : "Export PNG"}
        </button>
        <button
          onClick={clearPage}
          className="rounded bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700"
        >
          Clear Page
        </button>

        <button
          onClick={saveProject}
          className="rounded bg-purple-600 px-4 py-2 font-medium text-white hover:bg-purple-700"
        >
          Save Project
        </button>

        <input
          ref={projectInputRef}
          type="file"
          accept=".json,application/json"
          onChange={loadProject}
          className="hidden"
        />

        <button
          onClick={() => projectInputRef.current?.click()}
          className="rounded bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
        >
          Load Project
        </button>
      </div>
      </header>

      <div className="flex flex-col xl:flex-row min-h-[calc(100vh-4rem)]">
        <aside className="xl:w-56 shrink-0 border-r border-zinc-700 bg-zinc-800 p-4">
          <h2 className="mb-2 font-semibold">Page {active + 1} of {book.length}</h2>
          <div className="tools">
            <button disabled={book.length >= MAX_PAGES} onClick={() => {
              const next = book.slice();
              next.splice(active + 1, 0, blankPage());
              openPage(next, active + 1);
            }}>New page</button>
            {book.map((_, i) => (
              <button key={i} disabled={i === active} aria-current={i === active ? "page" : undefined}
                onClick={() => openPage(book, i)}>{i + 1}</button>
            ))}
          </div>
          <div className="tools">
            <button disabled={book.length >= MAX_PAGES} onClick={() => {
              const next = book.slice();
              next.splice(active + 1, 0, structuredClone(book[active]));
              openPage(next, active + 1);
            }}>Copy page</button>
            {[-1, 1].map(delta => (
              <button key={delta} disabled={!book[active + delta]}
                onClick={() => openPage(move(book, active, active + delta), active + delta)}>
                {delta < 0 ? "Earlier" : "Later"}
              </button>
            ))}
            <button disabled={book.length === 1} onClick={() => {
              if (!window.confirm("Remove this page? This cannot be undone.")) return;
              const next = book.filter((_, i) => i !== active);
              openPage(next, Math.min(active, next.length - 1));
            }}>Remove page</button>
          </div>
          <div className="tools">
            <label htmlFor="layout">Panel template</label>
            <select id="layout" value="" onChange={event => {
              const rows = layouts[event.target.value];
              if (!rows) return;
              const draft = arrange(rows, () => crypto.randomUUID());
              if (draft.length + bubbles.length > MAX_LAYERS) return alert("Too many layers.");
              if (panels.length && !window.confirm("Replace panels and artwork? Dialogue will stay.")) return;
              recordHistory();
              setPanels(draft);
              setSelectedPanelId(null);
            }}>
              <option value="" disabled>Choose layout</option>
              {Object.keys(layouts).map(name => <option key={name}>{name}</option>)}
            </select>
          </div>
          {layerIndex >= 0 && (
            <div className="tools">
              <h3 className="w-full text-sm font-medium">Layer order</h3>
              <button disabled={layerIndex === 0} onClick={() => reorder(layerIndex - 1)}>Lower</button>
              <button disabled={layerIndex === lastLayer} onClick={() => reorder(layerIndex + 1)}>Raise</button>
              <button disabled={layerIndex === 0} onClick={() => reorder(0)}>To back</button>
              <button disabled={layerIndex === lastLayer} onClick={() => reorder(lastLayer)}>To front</button>
            </div>
          )}
          <details className="mb-4">
            <summary className="cursor-pointer text-sm">Layers ({bubbles.length + panels.length})</summary>
            <div className="tools mt-2 max-h-52 overflow-auto">
              {bubbles.map((item, i) => (
                <button className="w-full truncate text-left" key={item.id} aria-pressed={item === selectedBubble}
                  onClick={() => { setSelectedBubbleId(item.id); setSelectedPanelId(null); }}>
                  Text {i + 1} · {item.text.slice(0, 24)}
                </button>
              )).reverse()}
              {panels.map((item, i) => (
                <button className="w-full text-left" key={item.id} aria-pressed={item === selectedPanel}
                  onClick={() => { setSelectedPanelId(item.id); setSelectedBubbleId(null); }}>
                  Panel {i + 1} · {item.image ? "Artwork" : "Empty"}
                </button>
              )).reverse()}
            </div>
          </details>
          <p className="text-sm text-zinc-400">
            Panels: {panels.length} · Bubbles: {bubbles.length}
          </p>
          <p className="mt-3 text-xs leading-5 text-zinc-300">
            Arrow keys move a selection. Hold Shift for 10 pixels. Escape deselects.
            Undo history resets when switching pages.
          </p>
        </aside>

        <section className="flex min-w-0 flex-1 items-start overflow-auto bg-zinc-700 p-3 sm:p-8">
          <div
            ref={mangaPageRef}
            tabIndex={0}
            aria-label="Manga page"
            className="relative mx-auto shrink-0 bg-white shadow-2xl"
            style={{
              width: PAGE_WIDTH,
              height: PAGE_HEIGHT,
            }}
            onPointerDown={() => {
              setSelectedPanelId(null);
              setSelectedBubbleId(null);
            }}
          >
            {panels.map((panel) => (
              <MangaPanel
                key={panel.id}
                panel={panel}
                selected={selectedPanelId === panel.id && !isExporting}  
                onSelect={() => {
                  setSelectedPanelId(panel.id);
                  setSelectedBubbleId(null);
                }}
                onMove={movePanel}
                onResize={resizePanel}
                onMoveArtwork={moveArtwork}
                onEditStart={recordHistory}
              />
            ))}
   
          {bubbles.map((bubble) => (
            <SpeechBubble
              key={bubble.id}
              bubble={bubble}
              selected={selectedBubbleId === bubble.id && !isExporting}
              onSelect={() => {
                setSelectedBubbleId(bubble.id);
                setSelectedPanelId(null);
              }}
              onMove={moveBubble}
              onResize={resizeBubble}
              onEditStart={recordHistory}
            />
          ))}
          </div>
        </section>

        <aside className="xl:w-64 shrink-0 border-l border-zinc-700 bg-zinc-800 p-4">
          <h2 className="mb-5 font-semibold">Properties</h2>

          
        {selectedBubble ? (
          <div className="space-y-4">
            <p className="font-semibold">Speech Bubble</p>

            <label className="block text-sm">
              Dialogue
              <textarea
              value={selectedBubble.text}
              onChange={(event) => {
                if (event.target.value === selectedBubble.text) return;

                startDialogueEdit();

                updateBubble(selectedBubble.id, {
                  text: event.target.value,
                });
              }}
              onBlur={() => {
                dialogueHistoryRecorded.current = false;
              }}
              rows={4}
              className="mt-2 w-full rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-white"
              />
            </label>

            {(["x", "y", "width", "height", "fontSize"] as const).map(
              (property) => (
                <label key={property} className="block text-sm">
                  {property === "fontSize"
                    ? "Font Size"
                    : property.toUpperCase()}

                  <input
                    type="number"
                    value={selectedBubble[property]}
                    onChange={(event) => {
                      const value = event.target.valueAsNumber;
                      if (!Number.isFinite(value)) return;
                      if (value === selectedBubble[property]) return;

                      startNumericEdit();

                      updateBubble(selectedBubble.id, {
                        [property]: value,
                      });
                    }}
                    onBlur={finishNumericEdit}
                    className="mt-1 w-full rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-white"
                  />
                </label>
              )
            )}
            
            <div className="space-y-4 border-t border-zinc-600 pt-4">
              <h3 className="font-medium">Bubble Styling</h3>

              <label className="block text-sm">
                Bubble Shape
                <select
                  value={selectedBubble.shape ?? "oval"}
                  onChange={(event) =>
                    editBubble(selectedBubble.id, {
                      shape: event.target.value as
                        "oval" | "rectangle" | "thought",
                    })
                  }
                  className="mt-2 w-full rounded border border-zinc-600 bg-zinc-900 px-3 py-2"
                >
                  <option value="oval">Oval</option>
                  <option value="rectangle">Rectangle</option>
                  <option value="thought">Thought Bubble</option>
                </select>
              </label>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={selectedBubble.showTail ?? false}
                  onChange={(event) =>
                    editBubble(selectedBubble.id, {
                      showTail: event.target.checked,
                    })
                  }
                />
                Show Speech Tail
              </label>

              <label className="block text-sm">
                Text Alignment
                <select
                  value={selectedBubble.textAlign ?? "center"}
                  onChange={(event) =>
                    editBubble(selectedBubble.id, {
                      textAlign: event.target.value as
                        "left" | "center" | "right",
                    })
                  }
                  className="mt-2 w-full rounded border border-zinc-600 bg-zinc-900 px-3 py-2"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={selectedBubble.bold ?? false}
                  onChange={(event) =>
                    editBubble(selectedBubble.id, {
                      bold: event.target.checked,
                    })
                  }
                />
                Bold Text
              </label>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={selectedBubble.italic ?? false}
                  onChange={(event) =>
                    editBubble(selectedBubble.id, {
                      italic: event.target.checked,
                    })
                  }
                />
                Italic Text
              </label>

              <label className="block text-sm">
                Outline Thickness
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={selectedBubble.borderWidth ?? 2}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (value === (selectedBubble.borderWidth ?? 2)) return;

                    startNumericEdit();

                    updateBubble(selectedBubble.id, {
                      borderWidth: value,
                    });
                  }}
                  onPointerUp={finishNumericEdit}
                  onPointerCancel={finishNumericEdit}
                  onBlur={finishNumericEdit}
                  className="mt-2 w-full"
                />
                <span className="text-xs text-zinc-400">
                  {selectedBubble.borderWidth ?? 2}px
                </span>
              </label>

              <label className="block text-sm">
                Outline Color
                <input
                  type="color"
                  value={selectedBubble.borderColor ?? "#000000"}
                  onChange={(event) => {
                    if (event.target.value === (selectedBubble.borderColor ?? "#000000")) return;

                    startNumericEdit();

                    updateBubble(selectedBubble.id, {
                      borderColor: event.target.value,
                    });
                  }}
                  onBlur={finishNumericEdit}
                  className="mt-2 block h-10 w-full cursor-pointer"
                />
              </label>

              <button
                onClick={resetBubbleStyling}
                className="w-full rounded bg-zinc-600 px-4 py-2 text-white hover:bg-zinc-500"
              >
                Reset Bubble Styling
              </button>
            </div>

            <button
              onClick={duplicateBubble}
              className="w-full rounded bg-blue-600 px-4 py-2 hover:bg-blue-700"
            >
              Duplicate Bubble
            </button>

            <button
              onClick={deleteBubble}
              className="w-full rounded bg-red-600 px-4 py-2 hover:bg-red-700"
            >
              Delete Bubble
            </button>
          </div>
        ) : selectedPanel ? (
          <div className="space-y-4">

              <p className="text-sm text-zinc-400">
                Selected Panel
              </p>

              {(
                ["x", "y", "width", "height"] as const
              ).map((property) => (
                <label
                  key={property}
                  className="block text-sm capitalize"
                >
                  {property}
                <input
                    type="number"
                    min={0}
                    max={
                      property === "x" || property === "width"
                        ? PAGE_WIDTH
                        : PAGE_HEIGHT
                    }
                    value={selectedPanel[property]}
                    onChange={(event) => {
                      const value = event.target.valueAsNumber;
                      if (!Number.isFinite(value)) return;
                      if (value === selectedPanel[property]) return;

                      startNumericEdit();

                      updatePanel(selectedPanel.id, {
                        [property]: value,
                      });
                    }}
                    onBlur={finishNumericEdit}
                    className="mt-1 w-full rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-white"
                  />
                </label>
              ))}

              <div className="border-t border-zinc-600 pt-4">
                <h3 className="mb-3 font-medium">Artwork</h3>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={uploadImage}
                  className="hidden"
                />

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded bg-emerald-600 px-4 py-2 hover:bg-emerald-700"
                >
                  {selectedPanel.image
                    ? "Replace Artwork"
                    : "Upload Artwork"}
                </button>

                {selectedPanel.image && (
                  <div className="mt-4 space-y-4">
                    <label className="block text-sm">
                      Drag Mode
                      <select
                        value={selectedPanel.imageMode}
                        onChange={(event) =>
                          updatePanel(selectedPanel.id, {
                            imageMode: event.target.value as
                              | "panel"
                              | "artwork",
                          })
                        }
                        className="mt-2 w-full rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-white"
                      >
                        <option value="panel">Move Panel</option>
                        <option value="artwork">Move Artwork</option>
                      </select>
                    </label>

                    
                    <label className="block text-sm">
                      Image X
                      <input
                        type="range"
                        min={-maxImageX}
                        max={maxImageX}
                        step={1}
                        value={selectedPanel.imageX}
                        disabled={maxImageX === 0}
                        onChange={(event) => {
                      const value = Number(event.target.value);
                      if (value === (selectedPanel.imageX ?? 0)) return;

                      startNumericEdit();

                      updatePanel(selectedPanel.id, {
                        imageX: value,
                      });
                    }}
                    onPointerUp={finishNumericEdit}
                    onPointerCancel={finishNumericEdit}
                    onKeyUp={finishNumericEdit}
                    onBlur={finishNumericEdit}
                        className="mt-2 w-full disabled:opacity-50"
                      />
                      <span className="text-xs text-zinc-400">
                        {Math.round(selectedPanel.imageX)}px
                        {" / "}
                        ±{Math.round(maxImageX)}px
                      </span>
                    </label>


                  
                    <label className="block text-sm">
                      Image Y
                      <input
                        type="range"
                        min={-maxImageY}
                        max={maxImageY}
                        step={1}
                        value={selectedPanel.imageY}
                        disabled={maxImageY === 0}
                        onChange={(event) => {
                      const value = Number(event.target.value);
                      if (value === (selectedPanel.imageY ?? 0)) return;

                      startNumericEdit();

                      updatePanel(selectedPanel.id, {
                        imageY: value,
                      });
                    }}
                    onPointerUp={finishNumericEdit}
                    onPointerCancel={finishNumericEdit}
                    onKeyUp={finishNumericEdit}
                    onBlur={finishNumericEdit}
                        className="mt-2 w-full disabled:opacity-50"
                      />
                      <span className="text-xs text-zinc-400">
                        {Math.round(selectedPanel.imageY)}px
                        {" / "}
                        ±{Math.round(maxImageY)}px
                      </span>
                    </label>


                    <label className="block text-sm">
                      Zoom
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={0.1}
                        value={selectedPanel.imageScale}
                        onChange={(event) => {
                      const value = Number(event.target.value);
                      if (value === (selectedPanel.imageScale ?? 1)) return;

                      startNumericEdit();

                      updatePanel(selectedPanel.id, {
                        imageScale: value,
                      });
                    }}
                    onPointerUp={finishNumericEdit}
                    onPointerCancel={finishNumericEdit}
                    onKeyUp={finishNumericEdit}
                    onBlur={finishNumericEdit}
                        className="mt-2 w-full"
                      />
                      <span className="text-xs text-zinc-400">
                        {Math.round(selectedPanel.imageScale * 100)}%
                      </span>
                    </label>

                    <button
                      onClick={resetCrop}
                      className="w-full rounded bg-zinc-600 px-4 py-2 hover:bg-zinc-500"
                    >
                      Reset Crop
                    </button>

                    <button
                      onClick={removeImage}
                      className="w-full rounded bg-zinc-600 px-4 py-2 hover:bg-zinc-500"
                    >
                      Remove Artwork
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={duplicatePanel}
                className="w-full rounded bg-blue-600 px-4 py-2 hover:bg-blue-700"
              >
                Duplicate Panel
              </button>

              <button
                onClick={deletePanel}
                className="w-full rounded bg-red-600 px-4 py-2 hover:bg-red-700"
              >
                Delete Panel
              </button>
            </div>
          ) : (
            <p className="text-sm text-zinc-400">
              Select a panel to edit its properties.
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
