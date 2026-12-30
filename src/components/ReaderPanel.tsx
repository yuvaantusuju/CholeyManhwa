"use client";

import { forwardRef, useEffect, useState } from "react";
import { ImageOff, LoaderCircle, RotateCw } from "lucide-react";
import { proxyImage } from "@/lib/client";

export const ReaderPanel = forwardRef<HTMLElement, {
  url: string;
  referer: string;
  index: number;
  total: number;
  eager?: boolean;
  showNumber: boolean;
  gap: number;
  paged?: boolean;
}>(function ReaderPanel({ url, referer, index, total, eager = false, showNumber, gap, paged = false }, ref) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => { setLoaded(false); setFailed(false); setRetry(0); }, [url]);
  const source = `${proxyImage(url, referer)}${retry ? `&retry=${retry}` : ""}`;

  return (
    <figure ref={ref} data-panel={index + 1} className="reader-panel" style={{ marginBottom: paged ? 0 : gap }} aria-label={`Panel ${index + 1} of ${total}`}>
      {!loaded && !failed && <div className="panel-loading"><LoaderCircle size={23} className="animate-spin text-[#999c90]" /></div>}
      {!failed ? (
        // Panel dimensions and formats vary by source; native images preserve their true aspect ratio.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={retry}
          src={source}
          alt={`Comic panel ${index + 1} of ${total}`}
          loading={eager || paged ? "eager" : "lazy"}
          fetchPriority={eager || paged ? "high" : "auto"}
          onLoad={() => setLoaded(true)}
          onError={() => { setFailed(true); setLoaded(false); }}
          style={{ visibility: loaded ? "visible" : "hidden" }}
        />
      ) : (
        <div className="panel-error"><div><ImageOff className="mx-auto mb-3" size={25} /><p className="m-0 text-[11px]">Panel {index + 1} could not be loaded.</p><button className="button button-outline !min-h-[38px] !text-[10px]" onClick={() => { setFailed(false); setRetry((value) => value + 1); }}><RotateCw size={13} /> Retry panel</button></div></div>
      )}
      {showNumber && <span className="reader-page-number">{index + 1} / {total}</span>}
    </figure>
  );
});
