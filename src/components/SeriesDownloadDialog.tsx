"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Archive, Check, Download, Files, FileText, LoaderCircle, Search, Square, Tablet, X } from "lucide-react";
import { KINDLE_PRESETS, type DownloadFormat, type DownloadOptions, type ExportProgress, type KindlePreset } from "@/lib/archive";
import type { Chapter } from "@/lib/types";

const DEFAULT_OPTIONS: DownloadOptions = {
  format: "pdf",
  packaging: "combined",
  parallel: 4,
  kindle: { preset: "paperwhite-11", grayscale: true, rightToLeft: true, splitSpreads: true, sliceStrips: true, quality: .85 },
};

const formats: { id: DownloadFormat; name: string; detail: string; icon: typeof FileText }[] = [
  { id: "pdf", name: "Combined PDF", detail: "One source panel per page, chapters in order", icon: FileText },
  { id: "cbz", name: "Comic archive · CBZ", detail: "Original images organized in chapter folders", icon: Archive },
  { id: "kindle-pdf", name: "Kindle PDF", detail: "One device-fitted document for the whole selection", icon: Tablet },
];

export function SeriesDownloadDialog({ title, chapters, busy, onClose, onDownload, onCancel }: {
  title: string;
  chapters: Chapter[];
  busy: (ExportProgress & { format?: DownloadFormat }) | null;
  onClose: () => void;
  onDownload: (chapters: Chapter[], options: DownloadOptions) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(chapters.length ? [chapters[chapters.length - 1].url] : []));
  const [options, setOptions] = useState<DownloadOptions>(DEFAULT_OPTIONS);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState(Math.max(0, chapters.length - 1));
  const [to, setTo] = useState(Math.max(0, chapters.length - 1));

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("choley.download.options.v1");
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<DownloadOptions>;
        setOptions({ ...DEFAULT_OPTIONS, ...parsed, kindle: { ...DEFAULT_OPTIONS.kindle, ...parsed.kindle } });
      }
    } catch {
      // Defaults are used when preferences cannot be read.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem("choley.download.options.v1", JSON.stringify(options));
  }, [options, hydrated]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const chosen = useMemo(() => chapters.filter((chapter) => selected.has(chapter.url)), [chapters, selected]);
  const visible = useMemo(() => chapters.map((chapter, index) => ({ chapter, index })).filter(({ chapter }) => `${chapter.name} ${chapter.number ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).reverse(), [chapters, query]);
  const progress = busy ? Math.min(100, (busy.completed / Math.max(1, busy.total)) * 100) : 0;
  const preset = KINDLE_PRESETS[options.kindle.preset];
  const fileLabel = options.format === "cbz" ? "CBZ" : options.format === "kindle-pdf" ? "Kindle PDF" : "PDF";
  const extension = options.format === "cbz" ? "CBZ" : "PDF";
  const separate = options.packaging === "separate";

  const choose = (chapterList: Chapter[]) => setSelected(new Set(chapterList.map((chapter) => chapter.url)));
  const toggleChapter = (chapter: Chapter) => {
    if (busy) return;
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(chapter.url)) next.delete(chapter.url); else next.add(chapter.url);
      return next;
    });
  };
  const applyRange = () => {
    const start = Math.min(from, to);
    const end = Math.max(from, to);
    choose(chapters.slice(start, end + 1));
  };
  const toggleOption = (key: "grayscale" | "rightToLeft" | "splitSpreads" | "sliceStrips") => {
    setOptions((current) => ({ ...current, kindle: { ...current.kindle, [key]: !current.kindle[key] } }));
  };

  return (
    <motion.div className="download-modal-backdrop series-download-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section className="download-dialog series-download-dialog" role="dialog" aria-modal="true" aria-labelledby="series-download-title" initial={{ opacity: 0, y: 30, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: .98 }} transition={{ type: "spring", stiffness: 330, damping: 30 }}>
        <div className="download-dialog-head">
          <div><p className="eyebrow">Build your offline run / {chapters.length} available</p><h2 id="series-download-title">Choose the chapters.<br /><em>Choose the edition.</em></h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close chapter downloads"><X size={17} /></button>
        </div>
        <div className="download-chapter"><span>{title}</span><strong>{busy ? `${busy.totalChapters ?? chosen.length} chapters · ${busy.phase === "preparing" ? "Indexing chapters" : "Rendering file"}` : `${chosen.length} selected · One combined download`}</strong></div>

        <div className="series-download-layout">
          <section className="chapter-picker" aria-label="Select chapters">
            <div className="picker-heading"><h3>01 / Select chapters</h3><span>{selected.size} of {chapters.length}</span></div>
            <label className="picker-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} disabled={Boolean(busy)} placeholder="Find a chapter…" aria-label="Filter downloadable chapters" /></label>
            <div className="picker-quick">
              <button disabled={Boolean(busy)} onClick={() => choose(chapters.slice(-5))}>Latest 5</button>
              <button disabled={Boolean(busy)} onClick={() => choose(chapters.slice(-10))}>Latest 10</button>
              <button disabled={Boolean(busy)} onClick={() => choose(chapters)}>Select all</button>
              <button disabled={Boolean(busy)} onClick={() => choose([])}>Clear</button>
            </div>
            <div className="range-picker">
              <label>From<select disabled={Boolean(busy)} value={from} onChange={(event) => setFrom(Number(event.target.value))}>{chapters.map((chapter, index) => <option key={chapter.url} value={index}>{chapter.number ?? index + 1} · {chapter.name}</option>)}</select></label>
              <label>To<select disabled={Boolean(busy)} value={to} onChange={(event) => setTo(Number(event.target.value))}>{chapters.map((chapter, index) => <option key={chapter.url} value={index}>{chapter.number ?? index + 1} · {chapter.name}</option>)}</select></label>
              <button className="button button-outline" disabled={Boolean(busy)} onClick={applyRange}>Apply range</button>
            </div>
            <div className="picker-list">
              {visible.map(({ chapter, index }) => <label key={chapter.url} className={`picker-chapter ${selected.has(chapter.url) ? "selected" : ""}`}>
                <input type="checkbox" checked={selected.has(chapter.url)} disabled={Boolean(busy)} onChange={() => toggleChapter(chapter)} />
                <span className="picker-checkbox">{selected.has(chapter.url) && <Check size={11} />}</span>
                <span className="picker-chapter-number">{chapter.number ?? index + 1}</span>
                <span className="picker-chapter-name">{chapter.name}</span>
              </label>)}
              {!visible.length && <p className="muted p-5 text-center text-[10px]">No chapter matches this search.</p>}
            </div>
          </section>

          <section className="edition-picker" aria-label="Select download format">
            <div className="picker-heading"><h3>02 / Select format</h3><span>{options.format === "cbz" ? ".cbz" : ".pdf"}</span></div>
            <div className="series-format-list" role="radiogroup" aria-label="Multi-chapter download format">
              {formats.map((format) => <button key={format.id} role="radio" aria-checked={options.format === format.id} disabled={Boolean(busy)} className={options.format === format.id ? "active" : ""} onClick={() => setOptions((current) => ({ ...current, format: format.id }))}>
                <span className="format-icon"><format.icon size={18} /></span><span><strong>{format.name}</strong><small>{format.detail}</small></span><span className="format-check">{options.format === format.id && <Check size={12} />}</span>
              </button>)}
            </div>

            <div className="pdf-packaging-options">
              <div className="pdf-packaging-inner">
                <span className="setting-label !text-[var(--muted)]">File packaging</span>
                <div className="pdf-packaging-segments" role="radiogroup" aria-label="File packaging">
                  <button role="radio" aria-checked={!separate} disabled={Boolean(busy)} className={!separate ? "active" : ""} onClick={() => setOptions((current) => ({ ...current, packaging: "combined" }))}><FileText size={15} /><span><strong>Combined {fileLabel}</strong><small>All chapters in one file</small></span></button>
                  <button role="radio" aria-checked={separate} disabled={Boolean(busy)} className={separate ? "active" : ""} onClick={() => setOptions((current) => ({ ...current, packaging: "separate" }))}><Files size={15} /><span><strong>Chapter by chapter</strong><small>One {extension} per selected chapter</small></span></button>
                </div>
                <p>{separate ? `${chosen.length || 0} separate ${fileLabel} file${chosen.length === 1 ? "" : "s"} will be saved, one after another. Your browser may ask permission for multiple downloads.` : `The entire selection is merged into one ${fileLabel} in chronological reading order.`}</p>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {options.format === "kindle-pdf" && <motion.div className="series-kindle-options" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                <div className="series-kindle-inner">
                  <label className="download-field">Device<select disabled={Boolean(busy)} value={options.kindle.preset} onChange={(event) => setOptions((current) => ({ ...current, kindle: { ...current.kindle, preset: event.target.value as KindlePreset } }))}>{Object.entries(KINDLE_PRESETS).map(([id, device]) => <option key={id} value={id}>{device.label} · {device.detail}</option>)}</select></label>
                  <label className="download-field">Quality<select disabled={Boolean(busy)} value={options.kindle.quality} onChange={(event) => setOptions((current) => ({ ...current, kindle: { ...current.kindle, quality: Number(event.target.value) } }))}><option value={.75}>Compact · 75%</option><option value={.85}>Balanced · 85%</option><option value={.92}>High · 92%</option></select></label>
                  <SeriesToggle label="Grayscale" checked={options.kindle.grayscale} disabled={Boolean(busy)} onClick={() => toggleOption("grayscale")} />
                  <SeriesToggle label="Slice tall strips" checked={options.kindle.sliceStrips} disabled={Boolean(busy)} onClick={() => toggleOption("sliceStrips")} />
                  <SeriesToggle label="Split spreads" checked={options.kindle.splitSpreads} disabled={Boolean(busy)} onClick={() => toggleOption("splitSpreads")} />
                  <SeriesToggle label="Right-to-left" checked={options.kindle.rightToLeft} disabled={Boolean(busy) || !options.kindle.splitSpreads} onClick={() => toggleOption("rightToLeft")} />
                  <p className="kindle-summary"><Tablet size={13} /> {preset.label} · {preset.detail}</p>
                </div>
              </motion.div>}
            </AnimatePresence>
            <div className="download-performance series-performance">
              <label className="download-field">Download speed<select disabled={Boolean(busy)} value={options.parallel} onChange={(event) => setOptions((current) => ({ ...current, parallel: Number(event.target.value) }))}><option value={2}>Saver · 2 connections</option><option value={4}>Balanced · 4 connections</option><option value={6}>Fast · 6 connections</option></select></label>
              <p>Also indexes up to four chapter pages in parallel. Panels remain in the correct reading order.</p>
            </div>
            <div className="edition-note"><strong>What you’ll get</strong><p>{separate ? `${chosen.length || 0} individually named ${fileLabel} file${chosen.length === 1 ? "" : "s"}. Each contains one complete chapter${options.format === "cbz" ? " with flat, numbered source panels" : options.format === "kindle-pdf" ? " rendered for the selected Kindle device" : ""}; memory is released between files.` : options.format === "cbz" ? `One CBZ containing ${chosen.length || "your"} chapter${chosen.length === 1 ? "" : "s"}, with numbered images inside separate chapter folders.` : `One ${options.format === "kindle-pdf" ? "Kindle-ready " : ""}PDF containing every panel from the selected chapters in reading order.`}</p><p>Large selections need more time and browser memory. Export smaller batches if your device has limited storage or RAM.</p></div>
          </section>
        </div>

        {busy ? <div className="download-busy" aria-live="polite">
          <div className="download-busy-label"><span><LoaderCircle size={14} className="animate-spin" /> {busy.message}</span><strong>{Math.round(progress)}%</strong></div>
          <div className="download-progress"><motion.span animate={{ width: `${progress}%` }} /></div>
          <div className="download-busy-meta"><span>{busy.completed} / {busy.total} {busy.phase === "preparing" ? "chapters indexed" : separate && busy.completed === busy.total && busy.message.startsWith("Saved separate") ? `chapter ${extension} files saved` : "panels processed"}</span>{busy.currentChapter && busy.totalChapters && busy.phase === "exporting" && <span>Chapter {busy.currentChapter} of {busy.totalChapters}</span>}{busy.outputPages !== undefined && <span>{busy.outputPages} PDF pages{separate ? " in current file" : ""}</span>}</div>
          <div className="download-dialog-actions"><button className="button button-outline" onClick={onClose}>Hide & continue</button><button className="button button-coral" onClick={onCancel}><Square size={13} /> Cancel export</button></div>
        </div> : <div className="download-dialog-footer"><p>{separate ? "Chapters are processed in order. Files already completed stay saved if a later chapter fails or you cancel." : "Every selected chapter is validated before the combined file is built. Nothing is saved if a chapter fails or you cancel."}</p><div className="download-dialog-actions"><button className="button button-outline" onClick={onClose}>Not now</button><button className="button button-dark" disabled={!chosen.length} onClick={() => onDownload(chosen, options)}><Download size={15} /> {separate ? `Download ${chosen.length || 0} separate ${extension} file${chosen.length === 1 ? "" : "s"}` : `Download ${chosen.length || ""} chapter${chosen.length === 1 ? "" : "s"}`}</button></div></div>}
      </motion.section>
    </motion.div>
  );
}

function SeriesToggle({ label, checked, disabled, onClick }: { label: string; checked: boolean; disabled: boolean; onClick: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} className="download-toggle series-toggle" disabled={disabled} onClick={onClick}><span><strong>{label}</strong></span><span className={`toggle-track ${checked ? "active" : ""}`}><span /></span></button>;
}
