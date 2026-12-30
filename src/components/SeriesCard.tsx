import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { SearchResult } from "@/lib/types";
import { seriesHref } from "@/lib/client";
import { Cover } from "@/components/Cover";

export function SeriesCard({ series, index, priority = false }: { series: SearchResult; index?: number; priority?: boolean }) {
  return (
    <Link href={seriesHref(series.url)} className="series-card group">
      <div className="series-card-visual">
        <Cover title={series.title} cover={series.cover} referer={series.url} className="series-card-cover" priority={priority} />
        {typeof index === "number" && <span className="series-card-index">{String(index + 1).padStart(2, "0")}</span>}
        <span className="series-card-arrow"><ArrowUpRight size={17} /></span>
      </div>
      <h3>{series.title}</h3>
      <div className="series-card-meta">
        <span>{series.latestChapter || "View chapters"}</span>
        <span>ToonGod</span>
      </div>
    </Link>
  );
}
