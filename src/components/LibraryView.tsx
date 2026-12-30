"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BookOpen, Bookmark, Clock3, LibraryBig, LoaderCircle, Search, Trash2 } from "lucide-react";
import { readerHref, relativeTime, seriesHref } from "@/lib/client";
import { listLibrary, listReadingProgress, removeLibraryItem } from "@/lib/localLibrary";
import type { LibraryEntry, ProgressEntry } from "@/lib/types";
import { Cover } from "@/components/Cover";

export function LibraryView() {
  const [tab, setTab] = useState<"reading" | "saved">("reading");
  const [history, setHistory] = useState<ProgressEntry[]>([]);
  const [saved, setSaved] = useState<LibraryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "title" | "progress">("recent");
  const [removing, setRemoving] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    try {
      setHistory(listReadingProgress());
      setSaved(listLibrary());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Your library could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredHistory = useMemo(() => history.filter((item) => `${item.title} ${item.chapterName}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : sort === "progress" ? b.percent - a.percent : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [history, query, sort]);
  const filteredSaved = useMemo(() => saved.filter((item) => item.title.toLowerCase().includes(query.toLowerCase())).sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [saved, query, sort]);

  const remove = (item: LibraryEntry) => {
    setRemoving(item.seriesUrl);
    try {
      removeLibraryItem(item.seriesUrl);
      setSaved((items) => items.filter((entry) => entry.seriesUrl !== item.seriesUrl));
      setToast(`Removed “${item.title}” from saved series`);
    } catch (requestError) {
      setToast(requestError instanceof Error ? requestError.message : "Could not remove series");
    } finally {
      setRemoving("");
    }
  };

  const completed = history.filter((item) => item.percent >= 95).length;

  return (
    <main>
      <section className="subpage-hero">
        <div className="page-shell">
          <p className="eyebrow">Private on this device · No database</p>
          <h1 className="display-title subpage-title mt-6">Your stories.<br /><em>Your place.</em></h1>
          <div className="mt-10 flex flex-wrap gap-x-12 gap-y-5">
            <div><span className="muted block text-[9px] uppercase tracking-[.12em]">In progress</span><strong className="serif mt-1 block text-3xl font-normal">{loading ? "—" : history.length}</strong></div>
            <div><span className="muted block text-[9px] uppercase tracking-[.12em]">Saved series</span><strong className="serif mt-1 block text-3xl font-normal">{loading ? "—" : saved.length}</strong></div>
            <div><span className="muted block text-[9px] uppercase tracking-[.12em]">Finished chapters</span><strong className="serif mt-1 block text-3xl font-normal">{loading ? "—" : completed}</strong></div>
          </div>
          <div className="library-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "reading"} className={tab === "reading" ? "active" : ""} onClick={() => setTab("reading")}><Clock3 size={13} className="mr-2 inline" />Continue reading</button>
            <button role="tab" aria-selected={tab === "saved"} className={tab === "saved" ? "active" : ""} onClick={() => setTab("saved")}><Bookmark size={13} className="mr-2 inline" />Saved series</button>
          </div>
        </div>
      </section>

      <section className="section-space">
        <div className="page-shell">
          <div className="chapter-toolbar">
            <label className="chapter-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${tab === "reading" ? "reading history" : "saved series"}…`} /></label>
            <select className="button button-outline !min-h-[46px] cursor-pointer" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="Sort library"><option value="recent">Recently updated</option><option value="title">Title A–Z</option>{tab === "reading" && <option value="progress">Most complete</option>}</select>
          </div>

          {loading ? <div className="library-list">{Array.from({ length: 4 }, (_, index) => <div className="library-row" key={index}><div className="skeleton aspect-[3/4] rounded" /><div><div className="skeleton h-7 w-2/3 rounded" /><div className="skeleton mt-3 h-3 w-1/3 rounded" /></div><div className="skeleton h-2 rounded" /><div className="skeleton h-11 w-28 rounded-full" /></div>)}</div> : error ? <div className="state-panel"><div><h3>Your shelf would not open.</h3><p>{error}</p></div><button className="button button-dark" onClick={() => void load()}>Try again</button></div> : (
            <AnimatePresence mode="wait">
              <motion.div key={tab} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: .3 }}>
                {tab === "reading" ? filteredHistory.length ? (
                  <div className="library-list">{filteredHistory.map((item) => (
                    <motion.article layout className="library-row" key={item.seriesUrl}>
                      <Link href={seriesHref(item.seriesUrl)}><Cover title={item.title} cover={item.cover} referer={item.seriesUrl} /></Link>
                      <div><Link href={seriesHref(item.seriesUrl)}><h3>{item.title}</h3></Link><p>{item.chapterName} · Panel {item.page} of {item.totalPages}<br />Last opened {relativeTime(item.updatedAt)}</p></div>
                      <div className="library-progress"><div className="progress-label"><span>{item.percent >= 95 ? "Chapter complete" : "Chapter progress"}</span><span>{Math.round(item.percent)}%</span></div><div className="progress-track"><span style={{ width: `${item.percent}%` }} /></div></div>
                      <Link className="button button-dark" href={readerHref({ url: item.chapterUrl, series: item.seriesUrl, title: item.title, chapter: item.chapterName, cover: item.cover })}>Resume <ArrowRight size={14} /></Link>
                    </motion.article>
                  ))}</div>
                ) : <div className="empty-state"><BookOpen className="mx-auto" size={34} /><h2>{query ? "No matching reads." : "Your next chapter awaits."}</h2><p>{query ? "Try a different title or clear your search." : "Open any chapter and Choley will quietly save your chapter, panel, and progress here. No account needed."}</p>{query ? <button className="button button-outline" onClick={() => setQuery("")}>Clear search</button> : <Link className="button button-dark" href="/browse">Find something to read <ArrowRight size={14} /></Link>}</div>
                : filteredSaved.length ? (
                  <div className="library-list">{filteredSaved.map((item) => {
                    const itemProgress = history.find((entry) => entry.seriesUrl === item.seriesUrl);
                    return <motion.article layout className="library-row" key={item.seriesUrl}>
                      <Link href={seriesHref(item.seriesUrl)}><Cover title={item.title} cover={item.cover} referer={item.seriesUrl} /></Link>
                      <div><Link href={seriesHref(item.seriesUrl)}><h3>{item.title}</h3></Link><p>{item.latestChapter || "Series saved"} · {item.totalChapters ?? "—"} chapters<br />Added {relativeTime(item.addedAt)}</p></div>
                      <div className="library-progress">{itemProgress ? <><div className="progress-label"><span>{itemProgress.chapterName}</span><span>{Math.round(itemProgress.percent)}%</span></div><div className="progress-track"><span style={{ width: `${itemProgress.percent}%` }} /></div></> : <p>Saved for later.<br />No reading progress yet.</p>}</div>
                      <div className="flex items-center gap-2">{itemProgress ? <Link className="button button-dark" href={readerHref({ url: itemProgress.chapterUrl, series: item.seriesUrl, title: item.title, chapter: itemProgress.chapterName, cover: item.cover })}>Resume <ArrowRight size={14} /></Link> : <Link className="button button-outline" href={seriesHref(item.seriesUrl)}>View chapters <ArrowRight size={14} /></Link>}<button className="icon-button" disabled={removing === item.seriesUrl} onClick={() => remove(item)} aria-label={`Remove ${item.title}`}>{removing === item.seriesUrl ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}</button></div>
                    </motion.article>;
                  })}</div>
                ) : <div className="empty-state"><LibraryBig className="mx-auto" size={34} /><h2>{query ? "No saved title matches." : "Keep the good ones close."}</h2><p>{query ? "Try another title or clear your search." : "Use Save to library on any series page. Your saved titles will be waiting here after every reload."}</p>{query ? <button className="button button-outline" onClick={() => setQuery("")}>Clear search</button> : <Link className="button button-dark" href="/browse">Explore live series <ArrowRight size={14} /></Link>}</div>}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </section>
      <AnimatePresence>{toast && <motion.div className="reader-toast" initial={{ opacity: 0, y: 15, x: "-50%" }} animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, x: "-50%" }}>{toast}</motion.div>}</AnimatePresence>
    </main>
  );
}
