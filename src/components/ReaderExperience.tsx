"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, BookOpen, Check, ChevronLeft, ChevronRight, Download, Expand, GalleryVerticalEnd, List, LoaderCircle, Menu, Pause, Play, RotateCw, Rows3, Settings2, X } from "lucide-react";
import { apiJson, readerHref, seriesHref } from "@/lib/client";
import { listLibrary, listReadingProgress, removeLibraryItem, saveLibraryItem, saveReadingProgress } from "@/lib/localLibrary";
import { downloadChapter, type DownloadFormat, type DownloadOptions, type ExportProgress } from "@/lib/archive";
import { chapterNumber, type Chapter, type ChapterPayload, type ProgressEntry, type Series } from "@/lib/types";
import { ReaderPanel } from "@/components/ReaderPanel";
import { DownloadDialog } from "@/components/DownloadDialog";

const DEFAULT_SETTINGS = {
  mode: "vertical" as "vertical" | "paged",
  width: 840,
  gap: 0,
  theme: "dark" as "dark" | "light" | "sepia",
  direction: "ltr" as "ltr" | "rtl",
  autoScroll: false,
  speed: 28,
  showPageNumbers: true,
};
type ReaderSettings = typeof DEFAULT_SETTINGS;

const normalizeUrl = (value: string) => value.replace(/\/$/, "").toLowerCase();

export function ReaderExperience({ chapterUrl, seriesUrl, seriesTitle, chapterName, cover }: {
  chapterUrl: string;
  seriesUrl?: string;
  seriesTitle?: string;
  chapterName?: string;
  cover?: string;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [payload, setPayload] = useState<ChapterPayload | null>(null);
  const [series, setSeries] = useState<Series | null>(null);
  const [seriesError, setSeriesError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [chapterQuery, setChapterQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [percent, setPercent] = useState(0);
  const [resumeTarget, setResumeTarget] = useState<ProgressEntry | null>(null);
  const [canSave, setCanSave] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [toast, setToast] = useState("");
  const [saved, setSaved] = useState(false);
  const [download, setDownload] = useState<(ExportProgress & { active: boolean; format: DownloadFormat }) | null>(null);
  const panelRefs = useRef<(HTMLElement | null)[]>([]);
  const downloadController = useRef<AbortController | null>(null);
  const latestPosition = useRef({ page: 1, total: 1, percent: 0 });

  const displayTitle = seriesTitle || series?.title || payload?.title || "Choley reader";
  const displayChapter = chapterName || "Online chapter";

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("choley.reader.settings.v1");
      if (stored) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(stored) as Partial<ReaderSettings>, autoScroll: false });
    } catch {
      // Invalid local preferences safely fall back to the defaults.
    } finally {
      setSettingsReady(true);
    }
  }, []);

  useEffect(() => {
    if (settingsReady) window.localStorage.setItem("choley.reader.settings.v1", JSON.stringify(settings));
  }, [settings, settingsReady]);

  const loadChapter = useCallback(async () => {
    if (!chapterUrl) {
      setError("No chapter URL was provided.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setPayload(null);
    setCurrentPage(1);
    setPercent(0);
    setCanSave(false);
    setResumeTarget(null);
    panelRefs.current = [];
    try {
      const progressRequest = Promise.resolve({ items: seriesUrl ? listReadingProgress(seriesUrl) : [] });
      const [chapterData, progressData] = await Promise.all([
        apiJson<ChapterPayload>(`/api/chapter?url=${encodeURIComponent(chapterUrl)}`),
        progressRequest,
      ]);
      setPayload(chapterData);
      setResumeTarget(progressData.items[0] ?? null);
      document.title = `${chapterName || "Chapter"} · ${seriesTitle || "CholeyManhwa"}`;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The chapter could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [chapterUrl, chapterName, seriesTitle, seriesUrl]);

  useEffect(() => { void loadChapter(); }, [loadChapter]);

  const loadSeries = useCallback(async () => {
    if (!seriesUrl) return;
    setSeriesError("");
    try {
      const data = await apiJson<Series>(`/api/parse?url=${encodeURIComponent(seriesUrl)}`);
      setSeries(data);
      const libraryItems = listLibrary();
      setSaved(libraryItems.some((item) => normalizeUrl(item.seriesUrl) === normalizeUrl(data.sourceUrl) || normalizeUrl(item.seriesUrl) === normalizeUrl(seriesUrl)));
    } catch (requestError) {
      setSeriesError(requestError instanceof Error ? requestError.message : "Chapter list unavailable.");
    }
  }, [seriesUrl]);

  useEffect(() => { setSeries(null); void loadSeries(); }, [loadSeries]);

  const orderedChapters = useMemo(() => {
    if (!series) return [];
    return series.chapters.map((chapter, index) => ({ chapter, index })).sort((a, b) => {
      if (a.chapter.number !== null && b.chapter.number !== null) return a.chapter.number - b.chapter.number || a.index - b.index;
      return a.index - b.index;
    }).map((item) => item.chapter);
  }, [series]);

  const currentChapterIndex = useMemo(() => {
    let index = orderedChapters.findIndex((chapter) => normalizeUrl(chapter.url) === normalizeUrl(payload?.chapterUrl || chapterUrl));
    if (index < 0 && chapterName) {
      const number = chapterNumber(chapterName, chapterUrl);
      if (number !== null) index = orderedChapters.findIndex((chapter) => chapter.number === number);
    }
    return index;
  }, [orderedChapters, payload?.chapterUrl, chapterUrl, chapterName]);
  const previousChapter = currentChapterIndex > 0 ? orderedChapters[currentChapterIndex - 1] : null;
  const nextChapter = currentChapterIndex >= 0 && currentChapterIndex < orderedChapters.length - 1 ? orderedChapters[currentChapterIndex + 1] : null;

  const goToChapter = useCallback((chapter: Chapter) => {
    setChaptersOpen(false);
    router.push(readerHref({ url: chapter.url, series: series?.sourceUrl || seriesUrl, title: displayTitle, chapter: chapter.name, cover: series?.cover || cover }));
  }, [router, series?.sourceUrl, series?.cover, seriesUrl, displayTitle, cover]);

  useEffect(() => {
    if (!payload || loading) return;
    const matches = resumeTarget && normalizeUrl(resumeTarget.chapterUrl) === normalizeUrl(chapterUrl) && resumeTarget.page > 1;
    if (!matches) {
      setCanSave(true);
      return;
    }
    const target = Math.min(resumeTarget.page, payload.imageCount);
    setCurrentPage(target);
    setPercent(resumeTarget.percent);
    if (settings.mode === "paged") {
      setToast(`Restored panel ${target}`);
      setCanSave(true);
      return;
    }
    const timer = window.setTimeout(() => {
      const panel = panelRefs.current[target - 1];
      if (panel) {
        panel.scrollIntoView({ block: "start", behavior: "auto" });
        window.scrollBy(0, -72);
        setToast(`Restored panel ${target}`);
      }
      setCanSave(true);
    }, 250);
    return () => window.clearTimeout(timer);
    // Restoration runs once per newly loaded chapter, not on every mode change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, loading]);

  useEffect(() => {
    if (!payload || settings.mode !== "vertical") return;
    let ticking = false;
    const update = () => {
      ticking = false;
      let page = 1;
      panelRefs.current.forEach((panel, index) => {
        if (panel && panel.getBoundingClientRect().top <= window.innerHeight * .38) page = index + 1;
      });
      setCurrentPage(page);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setPercent(Math.max(0, Math.min(100, (window.scrollY / max) * 100)));
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [payload, settings.mode, settings.gap, settings.width]);

  useEffect(() => {
    if (settings.mode === "paged" && payload) setPercent((currentPage / payload.imageCount) * 100);
  }, [currentPage, payload, settings.mode]);

  useEffect(() => {
    latestPosition.current = { page: currentPage, total: payload?.imageCount || 1, percent };
    if (!payload || !seriesUrl || !canSave) return;
    const timer = window.setTimeout(() => {
      saveReadingProgress({
        seriesUrl,
        chapterUrl,
        chapterName: displayChapter,
        title: displayTitle,
        cover: series?.cover || cover || null,
        page: currentPage,
        totalPages: payload.imageCount,
        percent,
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [currentPage, percent, payload, seriesUrl, canSave, chapterUrl, displayChapter, displayTitle, series?.cover, cover]);

  useEffect(() => {
    const saveOnExit = () => {
      if (!seriesUrl || !payload || !canSave) return;
      const position = latestPosition.current;
      saveReadingProgress({
        seriesUrl,
        chapterUrl,
        chapterName: displayChapter,
        title: displayTitle,
        cover: series?.cover || cover || null,
        page: position.page,
        totalPages: position.total,
        percent: position.percent,
      });
    };
    window.addEventListener("pagehide", saveOnExit);
    return () => window.removeEventListener("pagehide", saveOnExit);
  }, [seriesUrl, payload, canSave, chapterUrl, displayChapter, displayTitle, series?.cover, cover]);

  const goPage = useCallback((delta: number) => {
    if (!payload || settings.mode !== "paged") return;
    const target = currentPage + delta;
    if (target < 1) {
      if (previousChapter) goToChapter(previousChapter);
      return;
    }
    if (target > payload.imageCount) {
      if (nextChapter) goToChapter(nextChapter);
      else setToast("You reached the last panel");
      return;
    }
    setCurrentPage(target);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [payload, settings.mode, currentPage, previousChapter, nextChapter, goToChapter, reduceMotion]);

  useEffect(() => {
    if (!payload || settings.mode !== "paged") return;
    [currentPage - 1, currentPage + 1].forEach((page) => {
      const url = payload.images[page - 1];
      if (url) {
        const image = new Image();
        image.src = `/api/proxy-image?${new URLSearchParams({ url, referer: payload.chapterUrl }).toString()}`;
      }
    });
  }, [currentPage, payload, settings.mode]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement | null;
      if (element?.matches("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "Escape") { setSettingsOpen(false); setChaptersOpen(false); setDownloadOpen(false); return; }
      if (settingsOpen || chaptersOpen || downloadOpen || !payload) return;
      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => setToast("Fullscreen is unavailable in this browser"));
      }
      if (event.key.toLowerCase() === "s") setSettingsOpen(true);
      if (settings.mode === "paged") {
        if (event.key === "ArrowRight") { event.preventDefault(); goPage(settings.direction === "rtl" ? -1 : 1); }
        if (event.key === "ArrowLeft") { event.preventDefault(); goPage(settings.direction === "rtl" ? 1 : -1); }
        if (event.key === " ") { event.preventDefault(); goPage(event.shiftKey ? -1 : 1); }
      } else {
        if (event.key === " ") { event.preventDefault(); window.scrollBy({ top: (event.shiftKey ? -1 : 1) * window.innerHeight * .82, behavior: reduceMotion ? "auto" : "smooth" }); }
        if (event.key === "ArrowDown") { event.preventDefault(); window.scrollBy({ top: 140, behavior: "smooth" }); }
        if (event.key === "ArrowUp") { event.preventDefault(); window.scrollBy({ top: -140, behavior: "smooth" }); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goPage, settings.mode, settings.direction, settingsOpen, chaptersOpen, downloadOpen, payload, reduceMotion]);

  useEffect(() => {
    if (!settings.autoScroll || settings.mode !== "vertical" || settingsOpen || chaptersOpen || downloadOpen) return;
    let animation = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(50, now - previous) / 1000;
      previous = now;
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
        setSettings((value) => ({ ...value, autoScroll: false }));
        setToast("Auto-scroll paused at the end of the chapter");
        return;
      }
      window.scrollBy(0, settings.speed * delta);
      animation = window.requestAnimationFrame(tick);
    };
    animation = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animation);
  }, [settings.autoScroll, settings.mode, settings.speed, settingsOpen, chaptersOpen, downloadOpen]);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 100 || y < lastY - 5) setUiHidden(false);
      else if (y > lastY + 7) setUiHidden(true);
      lastY = y;
    };
    const onMouse = (event: MouseEvent) => { if (event.clientY < 75) setUiHidden(false); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("mousemove", onMouse);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("mousemove", onMouse); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), download?.active ? 5000 : 3000);
    return () => window.clearTimeout(timer);
  }, [toast, download?.active]);

  const toggleLibrary = () => {
    if (!seriesUrl) return;
    const savedUrl = series?.sourceUrl || seriesUrl;
    try {
      if (saved) {
        removeLibraryItem(savedUrl);
      } else {
        saveLibraryItem({
          seriesUrl: savedUrl,
          title: displayTitle,
          cover: series?.cover || cover || null,
          latestChapter: orderedChapters[orderedChapters.length - 1]?.name || displayChapter,
          totalChapters: series?.chapterCount || null,
        });
      }
      setSaved(!saved);
      setToast(saved ? "Removed from your library" : "Saved in this browser");
    } catch (requestError) {
      setToast(requestError instanceof Error ? requestError.message : "Library update failed");
    }
  };

  const startDownload = async (options: DownloadOptions) => {
    if (!payload || download?.active) return;
    const controller = new AbortController();
    downloadController.current = controller;
    const formatLabel = options.format === "kindle-pdf" ? "Kindle PDF" : options.format.toUpperCase();
    let finalProgress: ExportProgress = { completed: 0, total: payload.imageCount, message: `Preparing ${formatLabel}…` };
    setDownload({ active: true, format: options.format, ...finalProgress });
    setToast(finalProgress.message);
    try {
      await downloadChapter({
        images: payload.images,
        referer: payload.chapterUrl,
        title: displayTitle,
        chapter: displayChapter,
        signal: controller.signal,
        options,
        onProgress: (progress) => {
          finalProgress = progress;
          setDownload({ active: true, format: options.format, ...progress });
          setToast(progress.message);
        },
      });
      const pageNote = options.format !== "cbz" && finalProgress.outputPages ? ` · ${finalProgress.outputPages} pages` : "";
      setToast(`${formatLabel} saved${pageNote}`);
      setDownloadOpen(false);
    } catch (requestError) {
      const cancelled = requestError instanceof DOMException && requestError.name === "AbortError";
      setToast(cancelled ? "Chapter download cancelled" : requestError instanceof Error ? requestError.message : "Download failed");
      if (cancelled) setDownloadOpen(false);
    } finally {
      setDownload(null);
      downloadController.current = null;
    }
  };

  const jumpToPanel = (page: number) => {
    const target = Math.max(1, Math.min(payload?.imageCount || 1, page));
    setCurrentPage(target);
    if (settings.mode === "vertical") {
      window.requestAnimationFrame(() => {
        panelRefs.current[target - 1]?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
      });
    }
  };

  if (loading) {
    return <main className="reader-page reader-loading" data-theme={settings.theme}><div><div className="loader-mark" /><h1>Opening the chapter…</h1><p>Finding the original-quality panels and preparing your reading position. Large chapters can take a moment.</p></div></main>;
  }

  if (error || !payload) {
    return <main className="reader-page reader-loading" data-theme={settings.theme}><div><BookOpen className="mx-auto mb-6 text-[var(--coral)]" size={38} /><h1>The panels would not load.</h1><p>{error || "No chapter data was returned."}</p><div className="mt-7 flex flex-wrap justify-center gap-2"><button className="button button-acid" onClick={() => void loadChapter()}><RotateCw size={14} /> Retry chapter</button>{seriesUrl && <Link className="button button-outline !border-white/20 !text-inherit" href={seriesHref(seriesUrl)}>All chapters</Link>}<a className="button button-outline !border-white/20 !text-inherit" href={chapterUrl} target="_blank" rel="noreferrer">Open source</a></div></div></main>;
  }

  const filteredChapters = orderedChapters.filter((chapter) => `${chapter.name} ${chapter.number ?? ""}`.toLowerCase().includes(chapterQuery.toLowerCase())).reverse();

  return (
    <main className="reader-page" data-theme={settings.theme} onMouseMove={(event) => { if (event.clientY < 70) setUiHidden(false); }}>
      <div className="reader-progress-fixed" style={{ transform: `scaleX(${percent / 100})` }} />
      <header className={`reader-header ${uiHidden && !settingsOpen && !chaptersOpen && !downloadOpen ? "hidden-ui" : ""}`}>
        <div className="reader-header-inner">
          <Link href={seriesUrl ? seriesHref(seriesUrl) : "/browse"} className="reader-header-back flex w-max items-center gap-2 text-[10px] font-semibold"><ArrowLeft size={16} /><span>{seriesUrl ? "All chapters" : "Discover"}</span></Link>
          <div className="reader-title"><strong>{displayTitle}</strong><span>{displayChapter} · Panel {currentPage} / {payload.imageCount} · {Math.round(percent)}%</span></div>
          <div className="reader-header-actions">
            {seriesUrl && <button className={`reader-icon optional-mobile ${saved ? "active" : ""}`} onClick={toggleLibrary} aria-label={saved ? "Remove from library" : "Save to library"} title={saved ? "In your library" : "Save to library"}>{saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}</button>}
            <button className={`reader-icon optional-mobile ${download?.active ? "active" : ""}`} onClick={() => setDownloadOpen(true)} aria-label={download?.active ? "View download progress" : "Download chapter"} title="Download PDF, CBZ, or Kindle PDF">{download?.active ? <LoaderCircle size={17} className="animate-spin" /> : <Download size={17} />}</button>
            <button className="reader-icon" onClick={() => setChaptersOpen(true)} aria-label="Chapter list" title="Chapter list"><List size={18} /></button>
            <button className="reader-icon optional-mobile" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => setToast("Fullscreen is unavailable")); }} aria-label="Toggle fullscreen" title="Fullscreen (F)"><Expand size={17} /></button>
            <button className={`reader-icon ${settingsOpen ? "active" : ""}`} onClick={() => setSettingsOpen(true)} aria-label="Reader settings" title="Reader settings (S)"><Settings2 size={18} /></button>
          </div>
        </div>
      </header>

      <div className="reader-main">
        {settings.mode === "vertical" ? (
          <div className="reader-canvas" style={{ maxWidth: settings.width }}>
            <div className="reader-panels vertical">
              {payload.images.map((url, index) => <ReaderPanel key={`${url}-${index}`} ref={(element) => { panelRefs.current[index] = element; }} url={url} referer={payload.chapterUrl} index={index} total={payload.imageCount} eager={index < 3} showNumber={settings.showPageNumbers} gap={settings.gap} />)}
            </div>
          </div>
        ) : (
          <div className="paged-stage">
            <div className="reader-canvas" style={{ maxWidth: settings.width }}>
              <ReaderPanel key={currentPage} ref={(element) => { panelRefs.current[currentPage - 1] = element; }} url={payload.images[currentPage - 1]} referer={payload.chapterUrl} index={currentPage - 1} total={payload.imageCount} showNumber={settings.showPageNumbers} gap={0} paged eager />
            </div>
            <button className="page-nav-zone prev" onClick={() => goPage(settings.direction === "rtl" ? 1 : -1)} aria-label="Previous panel" />
            <button className="page-nav-zone next" onClick={() => goPage(settings.direction === "rtl" ? -1 : 1)} aria-label="Next panel" />
          </div>
        )}

        <section className="reader-bottom-nav">
          <p className="eyebrow">{nextChapter ? "Turn the page" : series && currentChapterIndex >= 0 ? "End of the available run" : "Chapter complete"}</p>
          <h2>{nextChapter ? "Ready for what happens next?" : series && currentChapterIndex >= 0 ? "You’re all caught up." : "You reached the last panel."}</h2>
          <p>{displayChapter} · {payload.imageCount} panels · {Math.round(percent)}% read</p>
          <div className="reader-bottom-actions">
            {previousChapter && <button className="button button-outline" onClick={() => goToChapter(previousChapter)}><ChevronLeft size={15} /> Previous</button>}
            {nextChapter && <button className="button button-acid" onClick={() => goToChapter(nextChapter)}>Next chapter <ChevronRight size={15} /></button>}
            {seriesUrl && <Link className="button button-outline" href={seriesHref(seriesUrl)}><Menu size={14} /> Chapter index</Link>}
            {!download?.active && <button className="button button-outline" onClick={() => setDownloadOpen(true)}><Download size={14} /> Download chapter</button>}
            {download?.active && <button className="button button-coral" onClick={() => downloadController.current?.abort()}>Cancel {download.format === "kindle-pdf" ? "Kindle PDF" : download.format.toUpperCase()} {download.completed}/{download.total}</button>}
          </div>
        </section>
      </div>

      <AnimatePresence>
        {(settingsOpen || chaptersOpen) && <motion.div className="fixed inset-0 z-50 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { setSettingsOpen(false); setChaptersOpen(false); }} />}
        {settingsOpen && (
          <motion.aside className="reader-settings" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 320 }} aria-label="Reader settings">
            <div className="settings-heading"><h2>Make it yours.</h2><button className="reader-icon" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={18} /></button></div>
            <div className="setting-group"><span className="setting-label">Reading mode</span><div className="setting-segments"><button className={settings.mode === "vertical" ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, mode: "vertical", autoScroll: false }))}><GalleryVerticalEnd size={14} className="mr-2 inline" />Vertical</button><button className={settings.mode === "paged" ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, mode: "paged", autoScroll: false }))}><Rows3 size={14} className="mr-2 inline" />Paged</button></div></div>
            <div className="setting-group"><label htmlFor="current-panel">Current panel <span>{currentPage} / {payload.imageCount}</span></label><input id="current-panel" type="range" min="1" max={payload.imageCount} value={currentPage} onChange={(event) => jumpToPanel(Number(event.target.value))} /></div>
            <div className="setting-group"><label htmlFor="reader-width">Panel width <span>{settings.width}px</span></label><input id="reader-width" type="range" min="520" max="1400" step="20" value={settings.width} onChange={(event) => setSettings((value) => ({ ...value, width: Number(event.target.value) }))} /></div>
            {settings.mode === "vertical" && <div className="setting-group"><label htmlFor="panel-gap">Panel spacing <span>{settings.gap}px</span></label><input id="panel-gap" type="range" min="0" max="32" step="4" value={settings.gap} onChange={(event) => setSettings((value) => ({ ...value, gap: Number(event.target.value) }))} /></div>}
            <div className="setting-group"><span className="setting-label">Canvas theme</span><div className="setting-segments three">{(["dark", "light", "sepia"] as const).map((theme) => <button key={theme} className={settings.theme === theme ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, theme }))}>{theme[0].toUpperCase() + theme.slice(1)}</button>)}</div></div>
            {settings.mode === "paged" && <div className="setting-group"><span className="setting-label">Navigation direction</span><div className="setting-segments"><button className={settings.direction === "ltr" ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, direction: "ltr" }))}>Left to right</button><button className={settings.direction === "rtl" ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, direction: "rtl" }))}>Right to left</button></div></div>}
            {settings.mode === "vertical" && <div className="setting-group"><span className="setting-label">Auto-scroll <button className="text-button !text-[var(--acid)]" onClick={() => setSettings((value) => ({ ...value, autoScroll: !value.autoScroll }))}>{settings.autoScroll ? <Pause size={12} /> : <Play size={12} />}{settings.autoScroll ? "Pause" : "Start"}</button></span><label htmlFor="scroll-speed">Speed <span>{settings.speed} px / sec</span></label><input id="scroll-speed" type="range" min="10" max="100" step="2" value={settings.speed} onChange={(event) => setSettings((value) => ({ ...value, speed: Number(event.target.value) }))} /></div>}
            <div className="setting-group"><span className="setting-label">Panel numbers</span><div className="setting-segments"><button className={settings.showPageNumbers ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, showPageNumbers: true }))}><Check size={13} className="mr-1 inline" />Visible</button><button className={!settings.showPageNumbers ? "active" : ""} onClick={() => setSettings((value) => ({ ...value, showPageNumbers: false }))}>Hidden</button></div></div>
            <div className="setting-group"><span className="setting-label">Offline copy</span><button className="button button-acid w-full" onClick={() => { setSettingsOpen(false); setDownloadOpen(true); }}>{download?.active ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}{download?.active ? `Exporting · ${download.completed}/${download.total}` : "PDF, CBZ or Kindle PDF"}</button><p className="settings-note !mt-3">Choose a universal PDF, original-image CBZ, or a device-fitted Kindle PDF with custom page rendering.</p></div>
            <p className="settings-note">Shortcuts: F fullscreen · S settings · Space next screen/panel · Arrow keys navigate. Settings and reading positions are saved automatically.</p>
          </motion.aside>
        )}
        {chaptersOpen && (
          <motion.aside className="chapter-drawer" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", damping: 30, stiffness: 320 }} aria-label="Chapter navigation">
            <div className="settings-heading"><div><p className="eyebrow">Chapter index</p><h2 className="mt-2">{displayTitle}</h2></div><button className="reader-icon" onClick={() => setChaptersOpen(false)} aria-label="Close chapters"><X size={18} /></button></div>
            <input value={chapterQuery} onChange={(event) => setChapterQuery(event.target.value)} placeholder="Filter by chapter…" aria-label="Filter chapters" />
            {seriesError && <div className="py-5"><p className="text-[11px] text-[#b4b6ab]">{seriesError}</p><button className="text-button mt-3 !text-[var(--acid)]" onClick={() => void loadSeries()}>Retry chapter list</button></div>}
            {!seriesUrl && <p className="py-5 text-[11px] leading-6 text-[#a7a99e]">This chapter was opened without its series link. Open a chapter from a Choley series page to enable previous/next navigation and saved reading progress.</p>}
            {seriesUrl && !series && !seriesError && <p className="flex items-center gap-2 py-5 text-[11px] text-[#a7a99e]"><LoaderCircle size={14} className="animate-spin" /> Loading the full chapter index…</p>}
            {filteredChapters.map((chapter) => <button key={chapter.url} className={`drawer-chapter w-full text-left ${normalizeUrl(chapter.url) === normalizeUrl(chapterUrl) ? "active" : ""}`} onClick={() => goToChapter(chapter)}><span>{chapter.name}</span>{normalizeUrl(chapter.url) === normalizeUrl(chapterUrl) ? <BookOpen size={13} /> : <ArrowRight size={13} />}</button>)}
            {series && !filteredChapters.length && <p className="py-5 text-[11px] text-[#a7a99e]">No chapter matches “{chapterQuery}”.</p>}
          </motion.aside>
        )}
        {downloadOpen && <DownloadDialog title={displayTitle} chapter={displayChapter} panelCount={payload.imageCount} busy={download} onClose={() => setDownloadOpen(false)} onDownload={(options) => void startDownload(options)} onCancel={() => downloadController.current?.abort()} />}
        {toast && <motion.div className="reader-toast" initial={{ opacity: 0, y: 16, x: "-50%" }} animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, y: 8, x: "-50%" }}>{download?.active && <LoaderCircle size={13} className="mr-2 inline animate-spin" />}{toast}</motion.div>}
      </AnimatePresence>
    </main>
  );
}
