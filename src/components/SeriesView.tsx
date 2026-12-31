"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownUp, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Bookmark, BookmarkCheck, ChevronDown, Download, ExternalLink, LoaderCircle, Search, Star } from "lucide-react";
import { apiJson, proxyImage, readerHref } from "@/lib/client";
import { listLibrary, listReadingProgress, removeLibraryItem, saveLibraryItem } from "@/lib/localLibrary";
import { downloadSeriesChapters, type DownloadFormat, type DownloadOptions, type ExportProgress } from "@/lib/archive";
import type { Chapter, ProgressEntry, Series } from "@/lib/types";
import { Cover } from "@/components/Cover";
import { Reveal } from "@/components/Reveal";
import { SeriesDownloadDialog } from "@/components/SeriesDownloadDialog";

export function SeriesView({ url }: { url: string }) {
  const [series, setSeries] = useState<Series | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [progress, setProgress] = useState<ProgressEntry | null>(null);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [visible, setVisible] = useState(60);
  const [expanded, setExpanded] = useState(false);
  const [toast, setToast] = useState("");
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [download, setDownload] = useState<(ExportProgress & { active: boolean; format: DownloadFormat }) | null>(null);
  const downloadController = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!url) {
      setError("No series URL was provided. Return to Discover and choose a series.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiJson<Series>(`/api/parse?url=${encodeURIComponent(url)}`);
      setSeries(data);
      const libraryItems = listLibrary();
      const progressItems = listReadingProgress(data.sourceUrl);
      setSaved(libraryItems.some((item) => item.seriesUrl === data.sourceUrl || item.seriesUrl === url));
      setProgress(progressItems[0] ?? null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "This series could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { downloadController.current?.abort(); }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const ordered = useMemo(() => {
    if (!series) return [];
    const indexed = series.chapters.map((chapter, index) => ({ chapter, index }));
    indexed.sort((a, b) => {
      if (a.chapter.number !== null && b.chapter.number !== null) return a.chapter.number - b.chapter.number || a.index - b.index;
      return a.index - b.index;
    });
    const list = indexed.map((item) => item.chapter);
    return order === "oldest" ? list : list.reverse();
  }, [series, order]);

  const filtered = useMemo(() => ordered.filter((chapter) => `${chapter.name} ${chapter.number ?? ""}`.toLowerCase().includes(query.toLowerCase().trim())), [ordered, query]);
  const oldestFirst = useMemo(() => order === "oldest" ? ordered : [...ordered].reverse(), [ordered, order]);
  // The display order can change without changing which chapter is first or latest.
  const firstChapter = oldestFirst[0];
  const latestChapter = oldestFirst[oldestFirst.length - 1];

  const toggleSave = () => {
    if (!series) return;
    try {
      if (saved) {
        removeLibraryItem(series.sourceUrl);
      } else {
        saveLibraryItem({
          seriesUrl: series.sourceUrl,
          title: series.title,
          cover: series.cover,
          latestChapter: latestChapter?.name ?? null,
          totalChapters: series.chapterCount,
        });
      }
      setSaved(!saved);
      setToast(saved ? "Removed from your library" : "Saved in this browser");
    } catch (requestError) {
      setToast(requestError instanceof Error ? requestError.message : "Could not update library");
    }
  };

  const startSeriesDownload = async (chapters: Chapter[], options: DownloadOptions) => {
    if (!series || download?.active || !chapters.length) return;
    const controller = new AbortController();
    downloadController.current = controller;
    const formatLabel = options.format === "kindle-pdf" ? "Kindle PDF" : options.format.toUpperCase();
    let finalProgress: ExportProgress = { completed: 0, total: chapters.length, phase: "preparing", totalChapters: chapters.length, message: `Preparing ${chapters.length} chapter${chapters.length === 1 ? "" : "s"}…` };
    setDownload({ active: true, format: options.format, ...finalProgress });
    setToast(finalProgress.message);
    try {
      await downloadSeriesChapters({
        title: series.title,
        chapters,
        options,
        signal: controller.signal,
        onProgress: (progress) => {
          finalProgress = progress;
          setDownload({ active: true, format: options.format, ...progress });
          setToast(progress.message);
        },
      });
      const separateFiles = options.packaging === "separate";
      const pageNote = !separateFiles && options.format !== "cbz" && finalProgress.outputPages ? ` · ${finalProgress.outputPages} pages` : "";
      setToast(separateFiles ? `${chapters.length} separate chapter ${formatLabel} file${chapters.length === 1 ? "" : "s"} saved` : `${formatLabel} saved · ${chapters.length} chapter${chapters.length === 1 ? "" : "s"}${pageNote}`);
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

  if (loading) {
    return <main className="min-h-[75vh]"><div className="page-shell py-16"><div className="grid gap-12 md:grid-cols-[240px_1fr]"><div className="skeleton aspect-[3/4.25] rounded-[10px]" /><div className="self-center"><div className="skeleton h-4 w-36 rounded" /><div className="skeleton mt-7 h-24 w-4/5 rounded" /><div className="skeleton mt-5 h-4 w-2/3 rounded" /><div className="skeleton mt-12 h-12 w-56 rounded-full" /></div></div><p className="muted mt-12 flex items-center gap-2 text-[11px]"><LoaderCircle className="animate-spin" size={15} /> Fetching live details and the complete chapter index…</p></div></main>;
  }

  if (error || !series) {
    return <main className="page-shell flex min-h-[70vh] items-center justify-center py-20"><div className="empty-state w-full max-w-2xl"><BookOpen className="mx-auto" size={34} /><h2>This page stayed closed.</h2><p>{error || "The series could not be loaded."}</p><div className="flex flex-wrap justify-center gap-3"><button className="button button-dark" onClick={() => void load()}>Try again</button><Link href="/browse" className="button button-outline"><ArrowLeft size={14} /> Back to discover</Link>{url && <a className="button button-outline" href={url} target="_blank" rel="noreferrer">Open source <ExternalLink size={13} /></a>}</div></div></main>;
  }

  const readLink = (chapter: Series["chapters"][number]) => readerHref({ url: chapter.url, series: series.sourceUrl, title: series.title, chapter: chapter.name, cover: series.cover });

  return (
    <main>
      <section className="series-hero">
        {series.cover && <div className="series-hero-bg" style={{ backgroundImage: `url("${proxyImage(series.cover, series.sourceUrl)}")` }} />}
        <div className="page-shell series-hero-inner">
          <motion.div initial={{ opacity: 0, y: 35, rotate: -3 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: .7 }}><Cover title={series.title} cover={series.cover} referer={series.sourceUrl} className="series-detail-cover" priority /></motion.div>
          <motion.div className="series-detail-copy" initial={{ opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .12 }}>
            <p className="eyebrow">{series.type || "Manhwa"} / {series.chapterCount} chapters</p>
            <h1>{series.title}</h1>
            {series.alternativeTitles.length > 0 && <p className="muted text-[10px]">Also known as {series.alternativeTitles.join(" · ")}</p>}
            <div className="meta-pills">
              {series.status && <span>{series.status}</span>}
              {series.genres.map((genre) => <span key={genre}>{genre}</span>)}
            </div>
            {series.description && <><p className={`series-description ${expanded ? "" : "collapsed"}`}>{series.description}</p><button className="text-button mt-3" onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : "Read synopsis"}<ChevronDown size={13} className={expanded ? "rotate-180" : ""} /></button></>}
            <dl className="series-facts">
              {series.author && <div><dt>Author</dt><dd>{series.author}</dd></div>}
              {series.artist && <div><dt>Artist</dt><dd>{series.artist}</dd></div>}
              <div><dt>Chapters</dt><dd>{series.chapterCount} live</dd></div>
              {series.rating && <div><dt>Source rating</dt><dd className="flex items-center gap-1"><Star size={11} fill="currentColor" /> {series.rating.toFixed(1)} / 10</dd></div>}
            </dl>
            <div className="series-actions">
              {progress ? <Link href={readerHref({ url: progress.chapterUrl, series: series.sourceUrl, title: series.title, chapter: progress.chapterName, cover: series.cover })} className="button button-dark">Resume {progress.chapterName} <ArrowRight size={15} /></Link> : firstChapter && <Link href={readLink(firstChapter)} className="button button-dark"><BookOpen size={15} /> Start from the beginning</Link>}
              <button className={`button ${download?.active ? "button-coral" : "button-outline"}`} onClick={() => setDownloadOpen(true)}>{download?.active ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}{download?.active ? `Exporting ${Math.round((download.completed / Math.max(1, download.total)) * 100)}%` : "Download chapters"}</button>
              {progress && latestChapter && <Link href={readLink(latestChapter)} className="button button-acid">Read latest <ArrowUpRight size={14} /></Link>}
              <button className="button button-outline" onClick={toggleSave}>{saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}{saved ? "In my library" : "Save to library"}</button>
              <a href={series.sourceUrl} target="_blank" rel="noreferrer" className="icon-button self-center" aria-label="Open original source"><ExternalLink size={15} /></a>
            </div>
            {series.notice && <p className="muted mt-4 text-[9px]">{series.notice}</p>}
          </motion.div>
        </div>
      </section>

      <section className="section-space">
        <div className="page-shell">
          <Reveal><div className="section-heading !mb-8"><div><p className="eyebrow">The complete run</p><h2>Choose a<br /><em>chapter.</em></h2></div><p className="section-heading-copy">Every chapter opens in the Choley reader. Your position saves automatically as you move through the panels.</p></div></Reveal>
          <div className="chapter-toolbar">
            <label className="chapter-search"><Search size={15} /><input value={query} onChange={(event) => { setQuery(event.target.value); setVisible(60); }} placeholder={`Search ${series.chapterCount} chapters…`} /></label>
            <button className="button button-outline !min-h-[46px]" onClick={() => setOrder(order === "newest" ? "oldest" : "newest")}><ArrowDownUp size={14} /> {order === "newest" ? "Newest first" : "Oldest first"}</button>
          </div>
          <div className="mb-4 flex justify-between text-[9px] uppercase tracking-[.1em] text-[var(--muted)]"><span>{filtered.length} matching chapters</span><span>{Math.min(visible, filtered.length)} shown</span></div>
          <motion.div layout className="chapter-list">
            <AnimatePresence initial={false}>
              {filtered.slice(0, visible).map((chapter, index) => (
                <motion.article layout key={chapter.url} className="chapter-row" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(index * .008, .15) }}>
                  <span className="chapter-index">{chapter.number !== null ? String(chapter.number).padStart(2, "0") : "—"}</span>
                  <div><h3>{chapter.name}</h3><p>{progress?.chapterUrl === chapter.url ? `Last read · panel ${progress.page} of ${progress.totalPages}` : "Read online in Choley"}</p></div>
                  <span className="chapter-date muted text-[9px]">{chapter.date || "ToonGod"}</span>
                  <Link href={readLink(chapter)} className="chapter-read">{progress?.chapterUrl === chapter.url ? "Resume" : "Read"}<ArrowRight size={14} /></Link>
                </motion.article>
              ))}
            </AnimatePresence>
          </motion.div>
          {!filtered.length && <div className="empty-state mt-6 !py-12"><h2>No chapter matches.</h2><p>Try a chapter number or clear your search.</p><button className="button button-outline" onClick={() => setQuery("")}>Clear search</button></div>}
          {visible < filtered.length && <button className="button button-outline mx-auto mt-9 flex" onClick={() => setVisible((count) => count + 60)}>Show 60 more <ChevronDown size={15} /></button>}
        </div>
      </section>

      <AnimatePresence>
        {downloadOpen && <SeriesDownloadDialog title={series.title} chapters={oldestFirst} busy={download} onClose={() => setDownloadOpen(false)} onDownload={(chapters, options) => void startSeriesDownload(chapters, options)} onCancel={() => downloadController.current?.abort()} />}
        {toast && <motion.div className="reader-toast" initial={{ opacity: 0, y: 15, x: "-50%" }} animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, y: 10, x: "-50%" }}>{download?.active && <LoaderCircle size={13} className="mr-2 inline animate-spin" />}{toast}</motion.div>}
      </AnimatePresence>
    </main>
  );
}
