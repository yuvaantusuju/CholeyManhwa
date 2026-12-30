"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Link2, LoaderCircle, Search, SlidersHorizontal } from "lucide-react";
import { apiJson, seriesHref } from "@/lib/client";
import type { SearchResult } from "@/lib/types";
import { SeriesCard } from "@/components/SeriesCard";
import { Reveal } from "@/components/Reveal";

const suggestions = ["Solo Leveling", "Eleceed", "The Beginning After The End", "Omniscient Reader", "Nano Machine", "Return of the Mount Hua Sect"];

export function BrowseView({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [sort, setSort] = useState<"source" | "title">("source");
  const [importUrl, setImportUrl] = useState("");
  const [importError, setImportError] = useState("");

  const runSearch = useCallback(async (value: string) => {
    setLoading(true);
    setError("");
    const started = performance.now();
    try {
      const endpoint = value.trim() ? `/api/search?q=${encodeURIComponent(value.trim())}` : "/api/discover";
      const data = await apiJson<{ results: SearchResult[] }>(endpoint);
      setResults(data.results);
      setActiveQuery(value.trim());
      setElapsed(Math.round(performance.now() - started));
    } catch (requestError) {
      setResults([]);
      setError(requestError instanceof Error ? requestError.message : "The source search failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQuery(initialQuery);
    void runSearch(initialQuery);
  }, [initialQuery, runSearch]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim().length === 1) {
      setError("Enter at least 2 characters, or clear the field to browse the live shelf.");
      return;
    }
    const next = query.trim();
    router.replace(next ? `/browse?q=${encodeURIComponent(next)}` : "/browse");
    if (next === initialQuery) void runSearch(next);
  };

  const importSeries = (event: FormEvent) => {
    event.preventDefault();
    setImportError("");
    try {
      const parsed = new URL(importUrl.trim());
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      router.push(seriesHref(parsed.href));
    } catch {
      setImportError("Paste a complete series URL beginning with http:// or https://.");
    }
  };

  const sorted = [...results].sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : 0);

  return (
    <main>
      <section className="subpage-hero">
        <div className="page-shell">
          <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>The whole shelf, one search away</motion.p>
          <h1 className="display-title subpage-title mt-6">Find your next<br /><em>favorite world.</em></h1>
          <form className="big-search" onSubmit={submit}>
            <label><Search size={23} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title, obsession, anything…" aria-label="Search ToonGod series" /></label>
            <button className="button button-dark" disabled={loading}>{loading ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowRight size={16} />} Search live</button>
          </form>
          <div className="quick-searches">
            {suggestions.map((suggestion) => <button key={suggestion} onClick={() => { setQuery(suggestion); router.push(`/browse?q=${encodeURIComponent(suggestion)}`); }}>{suggestion}</button>)}
          </div>
        </div>
      </section>

      <section className="section-space !pb-20">
        <div className="page-shell">
          <div className="discovery-toolbar !mt-0">
            <span>{loading ? "Asking the source…" : activeQuery ? `Results for “${activeQuery}” · ${results.length} found in ${elapsed} ms` : `Live discovery · ${results.length} series`}</span>
            <label className="flex items-center gap-2"><SlidersHorizontal size={13} /><span className="sr-only">Sort results</span><select className="cursor-pointer border-0 bg-transparent text-[10px] font-bold uppercase outline-none" value={sort} onChange={(event) => setSort(event.target.value as "source" | "title")}><option value="source">Source order</option><option value="title">Title A–Z</option></select></label>
          </div>
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div key="loading" className="card-grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{Array.from({ length: 12 }, (_, index) => <div key={index}><div className="skeleton aspect-[3/4.25] rounded-[10px]" /><div className="skeleton mt-4 h-3 w-4/5 rounded" /></div>)}</motion.div>
            ) : error ? (
              <motion.div key="error" className="state-panel" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}><div><h3>That search hit a wall.</h3><p>{error}</p></div><button className="button button-dark" onClick={() => void runSearch(activeQuery)}>Try again</button></motion.div>
            ) : sorted.length ? (
              <motion.div key={`${activeQuery}-${sort}`} className="card-grid" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {sorted.map((series, index) => <SeriesCard key={series.url} series={series} index={index} priority={index < 6} />)}
              </motion.div>
            ) : (
              <motion.div key="empty" className="empty-state" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Search className="mx-auto" size={30} /><h2>No titles found.</h2><p>Try a shorter title, check the spelling, or use the original series link below.</p><button className="button button-outline" onClick={() => { setQuery(""); router.push("/browse"); }}>Browse live shelf</button></motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section className="pb-28">
        <div className="page-shell grid gap-10 lg:grid-cols-[.65fr_1fr] lg:items-center">
          <Reveal><div><p className="eyebrow">Already have a link?</p><h2 className="display-title mt-5 text-[clamp(45px,5vw,72px)]">Skip the search.<br /><em className="text-[var(--coral)]">Open the story.</em></h2></div></Reveal>
          <Reveal className="import-box !mt-0" delay={.1}>
            <p className="flex items-center gap-2 text-[11px] font-bold"><Link2 size={15} /> Import a series URL</p>
            <p className="muted mt-2 text-[10px] leading-5">Use a full ToonGod series page. Choley will fetch its live metadata and chapter index.</p>
            <form onSubmit={importSeries}><input value={importUrl} onChange={(event) => setImportUrl(event.target.value)} placeholder="https://www.toongod.cc/webtoon/…" aria-label="Series URL" /><button className="button button-dark">Open series <ArrowUpRight size={14} /></button></form>
            {importError && <p className="mt-3 text-[10px] text-[#a33720]">{importError}</p>}
          </Reveal>
        </div>
      </section>
    </main>
  );
}
