"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Archive, Check, Download, FileText, LoaderCircle, Square, Tablet, X } from "lucide-react";
import { KINDLE_PRESETS, type DownloadFormat, type DownloadOptions, type ExportProgress, type KindlePreset } from "@/lib/archive";

const DEFAULT_OPTIONS: DownloadOptions = {
  format: "pdf",
  packaging: "combined",
  parallel: 4,
  kindle: { preset: "paperwhite-11", grayscale: true, rightToLeft: true, splitSpreads: true, sliceStrips: true, quality: .85 },
};

const formats: { id: DownloadFormat; name: string; subtitle: string; description: string; icon: typeof FileText }[] = [
  { id: "pdf", name: "PDF", subtitle: "Universal", description: "One original panel per page. Best for phones, tablets, and desktops.", icon: FileText },
  { id: "cbz", name: "CBZ", subtitle: "Original files", description: "Numbered source images in a comic archive for dedicated reader apps.", icon: Archive },
  { id: "kindle-pdf", name: "Kindle PDF", subtitle: "E-ink fitted", description: "Screen-sized pages with optional grayscale, slicing, and spread splitting.", icon: Tablet },
];

export function DownloadDialog({ title, chapter, panelCount, busy, onClose, onDownload, onCancel }: {
  title: string;
  chapter: string;
  panelCount: number;
  busy: ExportProgress | null;
  onClose: () => void;
  onDownload: (options: DownloadOptions) => void;
  onCancel: () => void;
}) {
  const [options, setOptions] = useState<DownloadOptions>(DEFAULT_OPTIONS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("choley.download.options.v1");
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<DownloadOptions>;
        setOptions({ ...DEFAULT_OPTIONS, ...parsed, kindle: { ...DEFAULT_OPTIONS.kindle, ...parsed.kindle } });
      }
    } catch {
      // Keep safe defaults if stored options are malformed.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem("choley.download.options.v1", JSON.stringify(options));
  }, [options, hydrated]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const selected = formats.find((format) => format.id === options.format) ?? formats[0];
  const extension = options.format === "cbz" ? ".cbz" : ".pdf";
  const progress = busy ? Math.min(100, (busy.completed / Math.max(1, busy.total)) * 100) : 0;
  const preset = KINDLE_PRESETS[options.kindle.preset];

  const toggle = (key: "grayscale" | "rightToLeft" | "splitSpreads" | "sliceStrips") => {
    setOptions((current) => ({ ...current, kindle: { ...current.kindle, [key]: !current.kindle[key] } }));
  };

  return (
    <motion.div className="download-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section className="download-dialog" role="dialog" aria-modal="true" aria-labelledby="download-title" initial={{ opacity: 0, y: 28, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 18, scale: .98 }} transition={{ type: "spring", stiffness: 340, damping: 30 }}>
        <div className="download-dialog-head">
          <div><p className="eyebrow">Offline edition / {panelCount} source panels</p><h2 id="download-title">Take the story<br /><em>with you.</em></h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close download options"><X size={17} /></button>
        </div>
        <div className="download-chapter"><span>{title}</span><strong>{chapter}</strong></div>

        <div className="download-formats" role="radiogroup" aria-label="Download format">
          {formats.map((format) => <button key={format.id} role="radio" aria-checked={options.format === format.id} disabled={Boolean(busy)} className={options.format === format.id ? "active" : ""} onClick={() => setOptions((current) => ({ ...current, format: format.id }))}>
            <span className="format-icon"><format.icon size={20} /></span><span className="format-name">{format.name}<small>{format.subtitle}</small></span><p>{format.description}</p><span className="format-check">{options.format === format.id && <Check size={12} />}</span>
          </button>)}
        </div>

        <AnimatePresence initial={false}>
          {options.format === "kindle-pdf" && <motion.div className="kindle-options" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            <div className="kindle-options-inner">
              <label className="download-field">Device preset<select disabled={Boolean(busy)} value={options.kindle.preset} onChange={(event) => setOptions((current) => ({ ...current, kindle: { ...current.kindle, preset: event.target.value as KindlePreset } }))}>{Object.entries(KINDLE_PRESETS).map(([id, device]) => <option key={id} value={id}>{device.label} · {device.detail}</option>)}</select></label>
              <label className="download-field">JPEG quality<select disabled={Boolean(busy)} value={options.kindle.quality} onChange={(event) => setOptions((current) => ({ ...current, kindle: { ...current.kindle, quality: Number(event.target.value) } }))}><option value={.75}>Compact · 75%</option><option value={.85}>Balanced · 85%</option><option value={.92}>High · 92%</option></select></label>
              <div className="kindle-toggles">
                <DownloadToggle label="Grayscale" detail="Smaller files for e-ink" checked={options.kindle.grayscale} disabled={Boolean(busy)} onClick={() => toggle("grayscale")} />
                <DownloadToggle label="Slice tall strips" detail="Fit webtoons to each screen" checked={options.kindle.sliceStrips} disabled={Boolean(busy)} onClick={() => toggle("sliceStrips")} />
                <DownloadToggle label="Split wide spreads" detail="Turn landscapes into two pages" checked={options.kindle.splitSpreads} disabled={Boolean(busy)} onClick={() => toggle("splitSpreads")} />
                <DownloadToggle label="Right-to-left spreads" detail="Right half before left half" checked={options.kindle.rightToLeft} disabled={Boolean(busy) || !options.kindle.splitSpreads} onClick={() => toggle("rightToLeft")} />
              </div>
              <p className="kindle-summary"><Tablet size={13} /> {preset.label} · {preset.detail} · {options.kindle.grayscale ? "grayscale" : "full color"}. {options.kindle.sliceStrips ? "Tall panels become multiple pages." : "Tall panels stay on one fitted page."}</p>
            </div>
          </motion.div>}
        </AnimatePresence>

        <div className="download-performance">
          <label className="download-field">Download speed<select disabled={Boolean(busy)} value={options.parallel} onChange={(event) => setOptions((current) => ({ ...current, parallel: Number(event.target.value) }))}><option value={2}>Saver · 2 panels at once</option><option value={4}>Balanced · 4 panels at once</option><option value={6}>Fast · 6 panels at once</option></select></label>
          <p>Parallel prefetch overlaps source requests with file rendering. Faster mode uses more bandwidth and temporary memory; source limits can still affect speed.</p>
        </div>

        {busy ? <div className="download-busy" aria-live="polite">
          <div className="download-busy-label"><span><LoaderCircle size={14} className="animate-spin" /> {busy.message}</span><strong>{Math.round(progress)}%</strong></div>
          <div className="download-progress"><motion.span animate={{ width: `${progress}%` }} transition={{ duration: .2 }} /></div>
          <div className="download-busy-meta"><span>{busy.completed} / {busy.total} source panels</span>{busy.outputPages !== undefined && <span>{busy.outputPages} PDF pages rendered</span>}</div>
          <div className="download-dialog-actions"><button className="button button-outline" onClick={onClose}>Hide & continue</button><button className="button button-coral" onClick={onCancel}><Square size={13} /> Cancel export</button></div>
        </div> : <div className="download-dialog-footer">
          <p>Generated locally in your browser. Keep this tab open until your device saves the file.</p>
          <div className="download-dialog-actions"><button className="button button-outline" onClick={onClose}>Not now</button><button className="button button-dark" onClick={() => onDownload(options)}><Download size={15} /> Download {selected.name} <span className="opacity-50">{extension}</span></button></div>
        </div>}
      </motion.section>
    </motion.div>
  );
}

function DownloadToggle({ label, detail, checked, disabled, onClick }: { label: string; detail: string; checked: boolean; disabled: boolean; onClick: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} className="download-toggle" disabled={disabled} onClick={onClick}><span><strong>{label}</strong><small>{detail}</small></span><span className={`toggle-track ${checked ? "active" : ""}`}><span /></span></button>;
}
