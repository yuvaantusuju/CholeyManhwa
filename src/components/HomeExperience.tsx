"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Bookmark, Check, ChevronDown, GalleryVerticalEnd, Keyboard, LoaderCircle, MousePointer2, RefreshCw, Rows3, Sparkles } from "lucide-react";
import { apiJson, readerHref, relativeTime } from "@/lib/client";
import { listReadingProgress } from "@/lib/localLibrary";
import type { ProgressEntry, SearchResult } from "@/lib/types";
import { Cover } from "@/components/Cover";
import { SeriesCard } from "@/components/SeriesCard";
import { Reveal } from "@/components/Reveal";

const heroFallback = ["Solo Leveling", "The Beginning After The End", "Eleceed"];
const faqs = [
  { q: "Where do the series and panels come from?", a: "CholeyManhwa keeps the original project's ToonGod backend. Search, series details, chapters, and panels are fetched live from the source when you request them. Covers and panels pass through our image proxy so hotlink protection does not break the reader." },
  { q: "Do I need an account to save my place?", a: "No. Saved series and your latest position in each title stay in this browser's local storage, so they survive reloads without an account, reader ID, server database, or reading-data API. Clearing this site's browser data will clear your library." },
  { q: "Vertical scroll or one panel at a time?", a: "Both. Long-strip mode is designed for webtoons, with adjustable page width and spacing. Paged mode supports arrow keys, click zones, and right-to-left navigation. Your reader preferences stay on this device." },
  { q: "What happens if the source is unavailable?", a: "Choley tries the source's known mirrors and shows the real error if every route fails. Nothing is presented as cached or downloaded when it is not. Use Retry, try another series, or open the original chapter in a new tab." },
  { q: "Can I keep a chapter for offline reading?", a: "Yes. Choose standard PDF for one source panel per page, CBZ for original images in a comic archive, or Kindle PDF for device-sized pages. Kindle export includes five screen presets, grayscale, quality controls, tall-strip slicing, spread splitting, and right-to-left ordering. Files are rendered locally with real progress and cancellation." },
];

function DiscoverySkeleton() {
  return <div className="card-grid">{Array.from({ length: 12 }, (_, index) => <div key={index}><div className="skeleton aspect-[3/4.25] rounded-[10px]" /><div className="skeleton mt-4 h-3 w-4/5 rounded" /><div className="skeleton mt-3 h-2 w-2/5 rounded" /></div>)}</div>;
}

function ReaderScene() {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const readerScale = useTransform(scrollYProgress, [0, .5, 1], [.78, 1, .88]);
  const readerRotate = useTransform(scrollYProgress, [0, .55], [-5, 0]);
  const leftX = useTransform(scrollYProgress, [0, .55, 1], ["-28vw", "0vw", "19vw"]);
  const rightX = useTransform(scrollYProgress, [0, .55, 1], ["28vw", "0vw", "-19vw"]);
  const floatOpacity = useTransform(scrollYProgress, [0, .15, .72, 1], [0, 1, 1, .15]);
  const floatScale = useTransform(scrollYProgress, [.55, 1], [1, .55]);
  const panelY = useTransform(scrollYProgress, [0, 1], [0, -90]);

  return (
    <section className="reader-scene-section" ref={ref} aria-label="Reader features">
      <div className="reader-scene-sticky">
        <div className="scene-title">
          <p className="eyebrow">Made for the long read</p>
          <h2>Less interface.<br /><em>More story.</em></h2>
        </div>
        <motion.div className="scene-reader" style={reduceMotion ? undefined : { scale: readerScale, rotate: readerRotate }}>
          <div className="scene-reader-bar"><span>Choley / Reader</span><span>Vertical mode · Panel view</span></div>
          <motion.div className="scene-panels" style={reduceMotion ? undefined : { y: panelY }}>
            <div className="scene-panel" /><div className="scene-panel" /><div className="scene-panel" />
          </motion.div>
        </motion.div>
        <motion.article className="scene-float scene-float-a" style={reduceMotion ? undefined : { x: leftX, opacity: floatOpacity, scale: floatScale }}>
          <GalleryVerticalEnd size={24} /><h3>Your flow, your rules.</h3><p>Switch between seamless vertical scroll and focused paged reading without losing your place.</p>
        </motion.article>
        <motion.article className="scene-float scene-float-b" style={reduceMotion ? undefined : { x: rightX, opacity: floatOpacity, scale: floatScale }}>
          <Bookmark size={24} /><h3>The exact panel.</h3><p>Your latest chapter, page, and reading percentage save locally as you go.</p>
        </motion.article>
        <motion.article className="scene-float scene-float-c" style={reduceMotion ? undefined : { x: rightX, opacity: floatOpacity, scale: floatScale }}>
          <Keyboard size={24} /><h3>Keep your hands still.</h3><p>Arrow keys, spacebar, click zones, fullscreen, and auto-scroll make long sessions effortless.</p>
        </motion.article>
      </div>
    </section>
  );
}

function ContinueReading({ items }: { items: ProgressEntry[] }) {
  if (!items.length) return null;
  return (
    <section className="pb-24">
      <div className="page-shell">
        <Reveal>
          <div className="section-heading !mb-8">
            <div><p className="eyebrow">Your corner</p><h2>Pick up where<br />you <em>left off.</em></h2></div>
            <Link href="/library" className="button button-outline">Open my library <ArrowUpRight size={15} /></Link>
          </div>
        </Reveal>
        <div className="library-list">
          {items.slice(0, 3).map((item) => (
            <div className="library-row" key={item.seriesUrl}>
              <Cover title={item.title} cover={item.cover} referer={item.seriesUrl} />
              <div><h3>{item.title}</h3><p>{item.chapterName} · Panel {item.page} of {item.totalPages}<br />Updated {relativeTime(item.updatedAt)}</p></div>
              <div className="library-progress"><div className="progress-label"><span>Read</span><span>{Math.round(item.percent)}%</span></div><div className="progress-track"><span style={{ width: `${item.percent}%` }} /></div></div>
              <Link className="button button-dark" href={readerHref({ url: item.chapterUrl, series: item.seriesUrl, title: item.title, chapter: item.chapterName, cover: item.cover })}>Resume <ArrowRight size={14} /></Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomeExperience() {
  const heroRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 180]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, .8]);
  const heroRotate = useTransform(scrollYProgress, [0, 1], [0, 8]);
  const copyY = useTransform(scrollYProgress, [0, 1], [0, -80]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [history, setHistory] = useState<ProgressEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [openFaq, setOpenFaq] = useState(0);

  const loadDiscovery = useCallback(async (pageNumber: number) => {
    setLoading(true);
    setError("");
    try {
      const data = await apiJson<{ results: SearchResult[] }>(`/api/discover?page=${pageNumber}`);
      setResults(data.results);
      setPage(pageNumber);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Discovery failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadDiscovery(1); }, [loadDiscovery]);
  useEffect(() => {
    setHistory(listReadingProgress());
  }, []);

  const heroSeries = heroFallback.map((title, index) => results[index] ?? { title, url: "", cover: null, latestChapter: null });
  const entrance = (delay: number) => reduceMotion ? {} : { initial: { y: "110%" }, animate: { y: "0%" }, transition: { duration: .95, delay, ease: [.2, .75, .2, 1] as const } };

  return (
    <main>
      <section className="hero" ref={heroRef}>
        <div className="hero-grid-bg" />
        <div className="page-shell hero-inner">
          <motion.div className="hero-copy" style={reduceMotion ? undefined : { y: copyY }}>
            <motion.p className="eyebrow" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .15 }}>The reader for your next obsession</motion.p>
            <h1 className="display-title hero-title">
              <span className="line"><motion.span {...entrance(.12)}>GET LOST</motion.span></span>
              <span className="line"><motion.span className="italic" {...entrance(.23)}>in the story.</motion.span></span>
              <span className="line"><motion.span {...entrance(.34)}>NOT THE ADS.</motion.span></span>
            </h1>
            <motion.div className="hero-bottom" initial={reduceMotion ? false : { opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .85, duration: .7 }}>
              <p className="hero-description"><strong>Discover, read, and remember.</strong> A beautifully quiet manhwa reader with live chapters, distraction-free panels, and your exact place saved.</p>
              <Link href="/browse" className="hero-round-link">Start<br />reading <ArrowUpRight className="ml-1 inline" size={14} /></Link>
            </motion.div>
          </motion.div>
          <motion.div className="hero-visual" style={reduceMotion ? undefined : { y: heroY, scale: heroScale, rotate: heroRotate }}>
            {heroSeries.map((series, index) => (
              <motion.div className="hero-cover" key={`${series.title}-${index}`} initial={reduceMotion ? false : { opacity: 0, y: 100, rotate: index * 8 - 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .35 + index * .14, duration: 1, ease: [.2, .75, .2, 1] }}>
                <Cover title={series.title} cover={series.cover} referer={series.url || undefined} priority />
              </motion.div>
            ))}
            <motion.div className="hero-sticker" animate={reduceMotion ? undefined : { rotate: [12, 17, 12] }} transition={{ duration: 5, repeat: Infinity }}>100%<br />AD-FREE<br />READING</motion.div>
          </motion.div>
          <a href="#fresh" className="hero-caption"><span className="live-dot" /> Live source shelves <ArrowDown size={13} /></a>
        </div>
      </section>

      <div className="pt-24"><ContinueReading items={history} /></div>

      <section className="section-space !pt-12" id="fresh">
        <div className="page-shell">
          <Reveal>
            <div className="section-heading">
              <div><p className="eyebrow">Fresh ink / Shelf {String(page).padStart(2, "0")}</p><h2>Worth a<br /><em>first chapter.</em></h2></div>
              <p className="section-heading-copy">Pulled live from the source. Open a cover for its synopsis, full chapter list, and one-tap reading.</p>
            </div>
          </Reveal>
          <div className="discovery-toolbar">
            <span>{loading ? "Turning the pages…" : `${results.length} live series · ToonGod`}</span>
            <button className="text-button" disabled={loading} onClick={() => void loadDiscovery(error ? page : page >= 10 ? 1 : page + 1)}>
              {loading ? <LoaderCircle size={13} className="animate-spin" /> : <RefreshCw size={13} />} {error ? "Try again" : "Another shelf"}
            </button>
          </div>
          {loading && !results.length ? <DiscoverySkeleton /> : error && !results.length ? (
            <div className="state-panel"><div><h3>The shelf is out of reach.</h3><p>{error}</p></div><div className="flex gap-2"><button className="button button-dark" onClick={() => void loadDiscovery(page)}>Retry</button><Link className="button button-outline" href="/browse">Search instead</Link></div></div>
          ) : (
            <motion.div layout className="card-grid">
              <AnimatePresence mode="popLayout">
                {results.slice(0, 18).map((series, index) => (
                  <motion.div layout key={series.url} initial={reduceMotion ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .95 }} transition={{ delay: Math.min(index * .035, .35) }}>
                    <SeriesCard series={series} index={index} priority={index < 3} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
          {error && results.length > 0 && <p className="muted mt-7 text-[11px]">Could not refresh this shelf: {error} The previous live results are still shown.</p>}
        </div>
      </section>

      <ReaderScene />

      <section className="manifesto section-space">
        <div className="page-shell">
          <Reveal><blockquote>“A reader should disappear.<br />The <em>world on the page</em> shouldn’t.”</blockquote></Reveal>
          <div className="manifesto-foot"><span>Choley principle N° 01</span><span>Built for panel-after-panel people</span></div>
        </div>
      </section>

      <section className="section-space" id="how-it-works">
        <div className="page-shell">
          <Reveal><div className="section-heading"><div><p className="eyebrow">Zero learning curve</p><h2>From found to<br /><em>fully absorbed.</em></h2></div><p className="section-heading-copy">No sign-up wall. No complicated setup. Just a live source backend and an opinionated, careful reader.</p></div></Reveal>
          <div className="steps-grid">
            {[
              { icon: MousePointer2, title: "Find your story", text: "Search live titles or paste a supported ToonGod series link. Every result opens real metadata and its complete chapter index." },
              { icon: Rows3, title: "Make it yours", text: "Choose vertical or paged mode, panel width, spacing, theme, reading direction, and fullscreen. Settings persist across chapters." },
              { icon: Check, title: "Leave and return", text: "Save a series to your private browser library. Choley remembers your latest chapter and panel so Resume always takes you back." },
            ].map((step, index) => <Reveal className="step" delay={index * .12} key={step.title}><span className="step-number">0{index + 1}</span><step.icon className="mt-8" size={22} /><h3>{step.title}</h3><p>{step.text}</p></Reveal>)}
          </div>
        </div>
      </section>

      <section className="section-space !pt-0">
        <div className="page-shell grid gap-14 lg:grid-cols-[.65fr_1fr]">
          <Reveal><div><p className="eyebrow">The fine print, made clear</p><h2 className="display-title mt-5 text-[clamp(48px,6vw,82px)]">Good to<br /><em className="text-[var(--coral)]">know.</em></h2><p className="section-heading-copy mt-7">Honest answers about sources, storage, and the reading experience.</p></div></Reveal>
          <Reveal className="faq-list" delay={.1}>
            {faqs.map((faq, index) => (
              <div className="faq-item" key={faq.q}>
                <button className="faq-question" onClick={() => setOpenFaq(openFaq === index ? -1 : index)} aria-expanded={openFaq === index}><span>{faq.q}</span><ChevronDown size={19} className={`shrink-0 transition-transform ${openFaq === index ? "rotate-180" : ""}`} /></button>
                <AnimatePresence initial={false}>{openFaq === index && <motion.div className="faq-answer" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .3 }}><p>{faq.a}</p></motion.div>}</AnimatePresence>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="pb-24">
        <div className="page-shell state-panel !bg-[var(--coral)] !border-[var(--ink)]">
          <div><p className="eyebrow">Ready when you are</p><h3 className="mt-4 !text-[clamp(30px,4vw,48px)]">One chapter becomes twelve.</h3><p className="!text-[var(--ink)]">We won’t tell. Find your next late-night read.</p></div>
          <Link href="/browse" className="button button-dark shrink-0"><Sparkles size={15} /> Explore the shelves</Link>
        </div>
      </section>
    </main>
  );
}
