"use client";

import type { PDFDocument } from "pdf-lib";

export const KINDLE_PRESETS = {
  "paperwhite-11": { width: 1236, height: 1648, label: "Paperwhite 11", detail: "1236 × 1648" },
  "paperwhite-12": { width: 1264, height: 1680, label: "Paperwhite 12", detail: "1264 × 1680" },
  oasis: { width: 1264, height: 1680, label: "Kindle Oasis", detail: "1264 × 1680" },
  scribe: { width: 1860, height: 2480, label: "Kindle Scribe", detail: "1860 × 2480" },
  basic: { width: 1072, height: 1448, label: "Kindle Basic", detail: "1072 × 1448" },
} as const;

export type KindlePreset = keyof typeof KINDLE_PRESETS;
export type DownloadFormat = "pdf" | "cbz" | "kindle-pdf";
export type FilePackaging = "combined" | "separate";
export type DownloadOptions = {
  format: DownloadFormat;
  /** Multi-chapter exports can be merged or saved as one file per chapter. */
  packaging: FilePackaging;
  /** Concurrent source requests; bounded to protect browser memory. */
  parallel: number;
  kindle: {
    preset: KindlePreset;
    grayscale: boolean;
    rightToLeft: boolean;
    splitSpreads: boolean;
    sliceStrips: boolean;
    quality: number;
  };
};
export type ExportProgress = {
  completed: number;
  total: number;
  message: string;
  outputPages?: number;
  phase?: "preparing" | "exporting";
  currentChapter?: number;
  totalChapters?: number;
};

export type ExportPanel = {
  url: string;
  referer: string;
  archiveName?: string;
  chapterIndex?: number;
};

type ExportRequest = {
  images: string[];
  referer: string;
  panels?: ExportPanel[];
  concurrency?: number;
  title: string;
  chapter: string;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
};

export type SeriesChapterInput = { name: string; url: string };

const safeFilename = (value: string) => value.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "chapter";
const panelSources = (request: ExportRequest): ExportPanel[] => request.panels ?? request.images.map((url) => ({ url, referer: request.referer }));
const assertActive = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException("Download cancelled", "AbortError"); };
const yieldToBrowser = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));
const requestLimit = (value?: number) => Number.isFinite(value) ? Math.max(1, Math.min(8, Math.round(value || 4))) : 4;

/**
 * Starts a bounded number of requests ahead, but always yields results in the
 * original panel order. Rejected promises are observed immediately to avoid
 * unhandled rejections when a sibling request fails or the user cancels.
 */
async function* orderedPrefetch<T, R>(items: readonly T[], worker: (item: T, index: number) => Promise<R>, concurrency = 4): AsyncGenerator<R> {
  const limit = requestLimit(concurrency);
  const pending = new Map<number, Promise<R>>();
  let nextToFetch = 0;
  const fill = () => {
    while (nextToFetch < items.length && pending.size < limit) {
      const index = nextToFetch;
      nextToFetch += 1;
      const promise = worker(items[index], index);
      promise.catch(() => undefined);
      pending.set(index, promise);
    }
  };
  fill();
  try {
    for (let index = 0; index < items.length; index += 1) {
      const promise = pending.get(index);
      if (!promise) throw new Error("The download pipeline lost a queued panel. Please retry.");
      const value = await promise;
      pending.delete(index);
      fill();
      yield value;
    }
  } finally {
    pending.clear();
  }
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 8000);
}

async function fetchPanel(url: string, referer: string, signal: AbortSignal, index: number) {
  assertActive(signal);
  const params = new URLSearchParams({ url, referer });
  const response = await fetch(`/api/proxy-image?${params.toString()}`, { signal });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error || `Panel ${index + 1} could not be fetched.`);
  }
  return response;
}

function imageExtension(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("avif")) return "avif";
  if (contentType.includes("gif")) return "gif";
  return "jpg";
}

export async function saveChapterAsCbz(request: ExportRequest) {
  const { title, chapter, signal, onProgress } = request;
  const sources = panelSources(request);
  const { downloadZip } = await import("client-zip");
  async function* files() {
    let index = 0;
    const responses = orderedPrefetch(
      sources,
      (source, panelIndex) => fetchPanel(source.url, source.referer, signal, panelIndex),
      request.concurrency,
    );
    for await (const response of responses) {
      const source = sources[index];
      if (!response.body) throw new Error(`Panel ${index + 1} had an empty response.`);
      const contentType = response.headers.get("content-type") || "image/jpeg";
      const completed = index + 1;
      onProgress({
        completed,
        total: sources.length,
        message: `Packed ${completed} of ${sources.length} source panels`,
        phase: "exporting",
        currentChapter: source.chapterIndex === undefined ? undefined : source.chapterIndex + 1,
      });
      const baseName = source.archiveName ?? String(completed).padStart(3, "0");
      yield {
        name: `${baseName}.${imageExtension(contentType)}`,
        input: response.body,
        lastModified: new Date(),
      };
      index += 1;
      await yieldToBrowser();
    }
  }
  const blob = await downloadZip(files()).blob();
  assertActive(signal);
  saveBlob(blob, `${safeFilename(title)} - ${safeFilename(chapter)}.cbz`);
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
function isPng(bytes: Uint8Array) {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

async function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error("The browser could not render a PDF page.")), "image/jpeg", quality);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function decodeToCanvas(blob: Blob, grayscale: boolean, quality: number) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error("A panel uses an image format this browser cannot convert. Try CBZ to preserve the original file.");
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas rendering is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (grayscale) context.filter = "grayscale(100%)";
    context.drawImage(bitmap, 0, 0);
    context.filter = "none";
    const bytes = await canvasToJpeg(canvas, quality);
    canvas.width = 0;
    canvas.height = 0;
    return bytes;
  } finally {
    bitmap.close();
  }
}

export async function saveChapterAsPdf(request: ExportRequest) {
  const { title, chapter, signal, onProgress } = request;
  const sources = panelSources(request);
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${title} — ${chapter}`);
  pdf.setCreator("CholeyManhwa");
  pdf.setProducer("CholeyManhwa PDF exporter");
  pdf.setSubject("One source panel per PDF page");

  let index = 0;
  const blobs = orderedPrefetch(
    sources,
    async (source, panelIndex) => (await fetchPanel(source.url, source.referer, signal, panelIndex)).blob(),
    request.concurrency,
  );
  for await (const blob of blobs) {
    assertActive(signal);
    const source = sources[index];
    onProgress({ completed: index, total: sources.length, message: `Rendering panel ${index + 1} of ${sources.length}`, phase: "exporting", currentChapter: source.chapterIndex === undefined ? undefined : source.chapterIndex + 1 });
    let bytes = new Uint8Array(await blob.arrayBuffer());
    let embedded;
    if (isJpeg(bytes)) {
      embedded = await pdf.embedJpg(bytes);
    } else if (isPng(bytes)) {
      embedded = await pdf.embedPng(bytes);
    } else {
      bytes = await decodeToCanvas(blob, false, .92);
      embedded = await pdf.embedJpg(bytes);
    }
    const pointScale = Math.min(.75, 14000 / embedded.width, 14000 / embedded.height);
    const width = Math.max(1, embedded.width * pointScale);
    const height = Math.max(1, embedded.height * pointScale);
    const page = pdf.addPage([width, height]);
    page.drawImage(embedded, { x: 0, y: 0, width, height });
    onProgress({ completed: index + 1, total: sources.length, message: `Added page ${index + 1} of ${sources.length}`, outputPages: index + 1, phase: "exporting", currentChapter: source.chapterIndex === undefined ? undefined : source.chapterIndex + 1 });
    index += 1;
    await yieldToBrowser();
  }

  assertActive(signal);
  onProgress({ completed: sources.length, total: sources.length, message: "Finalizing PDF document…", outputPages: sources.length, phase: "exporting" });
  const bytes = await pdf.save();
  assertActive(signal);
  saveBlob(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), `${safeFilename(title)} - ${safeFilename(chapter)}.pdf`);
}

type Crop = { sx: number; sy: number; sw: number; sh: number; align: "top" | "center" };

function sliceForScreen(width: number, height: number, targetWidth: number, targetHeight: number, sliceStrips: boolean): Crop[] {
  const ratio = targetHeight / targetWidth;
  if (!sliceStrips || height <= width * ratio * 1.2) return [{ sx: 0, sy: 0, sw: width, sh: height, align: "center" }];
  const sliceHeight = Math.max(1, Math.round(width * ratio));
  const slices = Math.ceil(height / sliceHeight);
  return Array.from({ length: slices }, (_, index) => ({
    sx: 0,
    sy: index * sliceHeight,
    sw: width,
    sh: Math.min(sliceHeight, height - index * sliceHeight),
    align: "top" as const,
  }));
}

function readingCrops(width: number, height: number, targetWidth: number, targetHeight: number, options: DownloadOptions["kindle"]): Crop[] {
  if (options.splitSpreads && width > height) {
    const half = Math.round(width / 2);
    const left = sliceForScreen(half, height, targetWidth, targetHeight, options.sliceStrips).map((crop) => ({ ...crop, sx: 0 }));
    const right = sliceForScreen(width - half, height, targetWidth, targetHeight, options.sliceStrips).map((crop) => ({ ...crop, sx: half }));
    return options.rightToLeft ? [...right, ...left] : [...left, ...right];
  }
  return sliceForScreen(width, height, targetWidth, targetHeight, options.sliceStrips);
}

async function renderKindlePages(pdf: PDFDocument, blob: Blob, target: { width: number; height: number }, options: DownloadOptions["kindle"], signal: AbortSignal) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error("A panel could not be decoded for Kindle conversion. Try standard PDF or CBZ instead.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Canvas rendering is unavailable in this browser.");
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  let rendered = 0;
  try {
    const crops = readingCrops(bitmap.width, bitmap.height, target.width, target.height, options);
    for (const crop of crops) {
      assertActive(signal);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, target.width, target.height);
      const scale = Math.min(target.width / crop.sw, target.height / crop.sh);
      const width = Math.max(1, Math.round(crop.sw * scale));
      const height = Math.max(1, Math.round(crop.sh * scale));
      const x = Math.round((target.width - width) / 2);
      const y = crop.align === "top" ? 0 : Math.round((target.height - height) / 2);
      context.filter = options.grayscale ? "grayscale(100%)" : "none";
      context.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, x, y, width, height);
      context.filter = "none";
      const bytes = await canvasToJpeg(canvas, options.quality);
      const image = await pdf.embedJpg(bytes);
      const page = pdf.addPage([target.width * .75, target.height * .75]);
      page.drawImage(image, { x: 0, y: 0, width: target.width * .75, height: target.height * .75 });
      rendered += 1;
      await yieldToBrowser();
    }
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
  return rendered;
}

export async function saveChapterAsKindlePdf(request: ExportRequest & { options: DownloadOptions["kindle"] }) {
  const { title, chapter, signal, onProgress, options } = request;
  const sources = panelSources(request);
  const { PDFDocument } = await import("pdf-lib");
  const preset = KINDLE_PRESETS[options.preset];
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${title} — ${chapter} — ${preset.label}`);
  pdf.setCreator("CholeyManhwa Kindle exporter");
  pdf.setProducer("CholeyManhwa Kindle PDF exporter");
  pdf.setSubject(`${preset.detail}, ${options.grayscale ? "grayscale" : "color"}, ${options.rightToLeft ? "right-to-left" : "left-to-right"}`);
  let outputPages = 0;

  let index = 0;
  const blobs = orderedPrefetch(
    sources,
    async (source, panelIndex) => (await fetchPanel(source.url, source.referer, signal, panelIndex)).blob(),
    request.concurrency,
  );
  for await (const blob of blobs) {
    assertActive(signal);
    const source = sources[index];
    onProgress({ completed: index, total: sources.length, message: `Converting panel ${index + 1} of ${sources.length}`, outputPages, phase: "exporting", currentChapter: source.chapterIndex === undefined ? undefined : source.chapterIndex + 1 });
    outputPages += await renderKindlePages(pdf, blob, preset, options, signal);
    onProgress({ completed: index + 1, total: sources.length, message: `Converted ${index + 1} of ${sources.length} panels`, outputPages, phase: "exporting", currentChapter: source.chapterIndex === undefined ? undefined : source.chapterIndex + 1 });
    index += 1;
  }

  assertActive(signal);
  onProgress({ completed: sources.length, total: sources.length, message: `Finalizing ${outputPages}-page Kindle PDF…`, outputPages, phase: "exporting" });
  const bytes = await pdf.save({ useObjectStreams: true });
  assertActive(signal);
  saveBlob(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), `${safeFilename(title)} - ${safeFilename(chapter)} - ${safeFilename(preset.label)}.pdf`);
}

export async function downloadChapter(request: ExportRequest & { options: DownloadOptions }) {
  const optimized = { ...request, concurrency: requestLimit(request.options.parallel) };
  if (request.options.format === "cbz") return saveChapterAsCbz(optimized);
  if (request.options.format === "pdf") return saveChapterAsPdf(optimized);
  return saveChapterAsKindlePdf({ ...optimized, options: request.options.kindle });
}

export async function downloadSeriesChapters({ title, chapters, options, signal, onProgress }: {
  title: string;
  chapters: SeriesChapterInput[];
  options: DownloadOptions;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}) {
  if (!chapters.length) throw new Error("Select at least one chapter to download.");
  const panels: ExportPanel[] = [];
  const images: string[] = [];

  // Index a few chapter pages concurrently, but flatten the results in reading
  // order. Image bytes still wait until every selected chapter is validated.
  const indexingConnections = Math.min(4, requestLimit(options.parallel));
  onProgress({
    completed: 0,
    total: chapters.length,
    phase: "preparing",
    totalChapters: chapters.length,
    message: `Indexing ${chapters.length} chapter${chapters.length === 1 ? "" : "s"} with ${indexingConnections} parallel connection${indexingConnections === 1 ? "" : "s"}`,
  });
  const discovered = orderedPrefetch(chapters, async (chapter, chapterIndex) => {
    assertActive(signal);
    const response = await fetch(`/api/chapter?${new URLSearchParams({ url: chapter.url }).toString()}`, { signal });
    const data = await response.json().catch(() => ({})) as { error?: string; images?: string[]; chapterUrl?: string };
    if (!response.ok) throw new Error(`${chapter.name}: ${data.error || "could not be prepared."}`);
    if (!data.images?.length) throw new Error(`${chapter.name}: no readable panels were found.`);
    return { chapter, chapterIndex, images: data.images, chapterUrl: data.chapterUrl || chapter.url };
  }, indexingConnections);

  let completedChapters = 0;
  for await (const result of discovered) {
    if (options.packaging === "separate") {
      // One file at a time: bytes and panels can be released before moving to
      // the next chapter. Each format uses its real single-chapter exporter.
      const fileLabel = options.format === "cbz" ? "CBZ" : options.format === "kindle-pdf" ? "Kindle PDF" : "PDF";
      onProgress({
        completed: 0,
        total: result.images.length,
        phase: "exporting",
        currentChapter: result.chapterIndex + 1,
        totalChapters: chapters.length,
        message: `Starting separate ${fileLabel} ${result.chapterIndex + 1} of ${chapters.length} · ${result.chapter.name}`,
      });
      const singleRequest = {
        images: result.images,
        referer: result.chapterUrl,
        title,
        chapter: result.chapter.name,
        signal,
        concurrency: requestLimit(options.parallel),
        onProgress: (progress: ExportProgress) => onProgress({
          ...progress,
          phase: "exporting" as const,
          currentChapter: result.chapterIndex + 1,
          totalChapters: chapters.length,
          message: `${fileLabel} ${result.chapterIndex + 1}/${chapters.length} · ${progress.message}`,
        }),
      };
      if (options.format === "cbz") {
        await saveChapterAsCbz(singleRequest);
      } else if (options.format === "kindle-pdf") {
        await saveChapterAsKindlePdf({ ...singleRequest, options: options.kindle });
      } else {
        await saveChapterAsPdf(singleRequest);
      }
      completedChapters += 1;
      onProgress({
        completed: completedChapters,
        total: chapters.length,
        phase: "exporting",
        currentChapter: result.chapterIndex + 1,
        totalChapters: chapters.length,
        outputPages: result.images.length,
        message: `Saved separate ${fileLabel} ${completedChapters} of ${chapters.length} · ${result.chapter.name}`,
      });
      await yieldToBrowser();
      continue;
    }

    result.images.forEach((url, panelIndex) => {
      images.push(url);
      panels.push({
        url,
        referer: result.chapterUrl,
        chapterIndex: result.chapterIndex,
        archiveName: `${String(result.chapterIndex + 1).padStart(3, "0")} - ${safeFilename(result.chapter.name)}/${String(panelIndex + 1).padStart(3, "0")}`,
      });
    });
    completedChapters += 1;
    onProgress({
      completed: completedChapters,
      total: chapters.length,
      phase: "preparing",
      currentChapter: result.chapterIndex + 1,
      totalChapters: chapters.length,
      message: `Indexed ${completedChapters} of ${chapters.length} chapters · ${panels.length} panels found`,
    });
    await yieldToBrowser();
  }

  if (options.packaging === "separate") return;

  const chapterLabel = chapters.length === 1 ? chapters[0].name : `${chapters[0].name} to ${chapters[chapters.length - 1].name}`;
  await downloadChapter({
    images,
    panels,
    referer: chapters[0].url,
    title,
    chapter: chapterLabel,
    signal,
    options,
    onProgress: (progress) => onProgress({ ...progress, phase: "exporting", totalChapters: chapters.length }),
  });
}
