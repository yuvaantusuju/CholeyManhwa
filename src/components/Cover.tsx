"use client";

import { useEffect, useState } from "react";
import { proxyImage } from "@/lib/client";

export function Cover({ title, cover, referer, className = "", priority = false }: {
  title: string;
  cover?: string | null;
  referer?: string;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [cover]);
  return (
    <div className={`cover-art ${className}`}>
      {cover && !failed ? (
        // Remote images are streamed through the source-aware backend proxy.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={proxyImage(cover, referer)}
          alt={`${title} cover`}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="cover-fallback" aria-label={`${title} cover unavailable`}>
          <span>Choley original</span>
          <strong>{title}</strong>
          <span>Read online</span>
        </div>
      )}
    </div>
  );
}
