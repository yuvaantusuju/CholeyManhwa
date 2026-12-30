"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Bookmark, LoaderCircle, Search, X } from "lucide-react";
import { apiJson, seriesHref } from "@/lib/client";
import type { SearchResult } from "@/lib/types";
import { Cover } from "@/components/Cover";

const quickSearches = ["Solo Leveling", "Eleceed", "Omniscient Reader", "Nano Machine"];

export function SiteHeader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setError("");
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await apiJson<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        setResults(data.results.slice(0, 5));
      } catch (requestError) {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : "Search failed.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 450);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [query]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setOpen(false);
    router.push(`/browse?q=${encodeURIComponent(query.trim())}`);
  };

  const quickSearch = (value: string) => {
    setOpen(false);
    router.push(`/browse?q=${encodeURIComponent(value)}`);
  };

  return (
    <>
      <header className="site-header">
        <div className="page-shell site-header-inner">
          <Link href="/" className="brand" aria-label="CholeyManhwa home">
            <span className="brand-mark">C</span>
            <span>CholeyManhwa<small>®</small></span>
          </Link>
          <nav className="main-nav" aria-label="Main navigation">
            <Link href="/browse">Discover</Link>
            <Link href="/library">My library</Link>
            <Link href="/#how-it-works">How it works</Link>
          </nav>
          <div className="header-actions">
            <button className="header-search" onClick={() => setOpen(true)} aria-label="Search series">
              <Search size={15} /><span>Find your next story</span><kbd>⌘ K</kbd>
            </button>
            <Link href="/library" className="icon-button" aria-label="Open my library"><Bookmark size={15} /></Link>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            className="dialog-backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
          >
            <motion.section
              className="search-dialog" role="dialog" aria-modal="true" aria-label="Search manhwa"
              initial={{ opacity: 0, y: -24, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -15, scale: .98 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
            >
              <form className="search-dialog-form" onSubmit={submit}>
                {loading ? <LoaderCircle size={22} className="animate-spin" /> : <Search size={22} />}
                <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a title…" aria-label="Series title" />
                <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Close search"><X size={17} /></button>
              </form>
              <div className="search-dialog-body">
                {query.trim().length < 2 ? (
                  <>
                    <p className="eyebrow">Start somewhere good</p>
                    <div className="quick-searches">
                      {quickSearches.map((item) => <button key={item} onClick={() => quickSearch(item)}>{item}</button>)}
                    </div>
                    <p className="muted mt-6 text-[11px] leading-6">Search is live from ToonGod. You can also paste any supported series URL from the Discover page.</p>
                  </>
                ) : error ? (
                  <div className="py-4"><p className="font-medium">{error}</p><button className="text-button mt-4" onClick={submit}>Try full search <ArrowRight size={14} /></button></div>
                ) : results.length ? (
                  <>
                    <p className="eyebrow mb-2">Live matches</p>
                    {results.map((result) => (
                      <Link key={result.url} href={seriesHref(result.url)} className="dialog-result" onClick={() => setOpen(false)}>
                        <Cover title={result.title} cover={result.cover} referer={result.url} />
                        <span><strong className="block text-[12px]">{result.title}</strong><small className="muted text-[9px]">{result.latestChapter || "View all chapters"}</small></span>
                        <ArrowRight size={15} />
                      </Link>
                    ))}
                    <button className="text-button mt-5" onClick={submit}>See all results <ArrowRight size={14} /></button>
                  </>
                ) : !loading ? (
                  <p className="muted py-4 text-[12px]">No quick matches yet. Press Enter to run a full source search.</p>
                ) : <p className="muted py-4 text-[12px]">Looking through the source shelves…</p>}
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
