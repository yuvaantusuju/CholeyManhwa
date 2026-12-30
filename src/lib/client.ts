"use client";

export function proxyImage(url: string | null | undefined, referer?: string) {
  if (!url) return "";
  const params = new URLSearchParams({ url });
  if (referer) params.set("referer", referer);
  return `/api/proxy-image?${params.toString()}`;
}

export function seriesHref(url: string) {
  return `/series?${new URLSearchParams({ url }).toString()}`;
}

export function readerHref(input: { url: string; series?: string; title?: string; chapter?: string; cover?: string | null }) {
  const params = new URLSearchParams({ url: input.url });
  if (input.series) params.set("series", input.series);
  if (input.title) params.set("title", input.title);
  if (input.chapter) params.set("chapter", input.chapter);
  if (input.cover) params.set("cover", input.cover);
  return `/read?${params.toString()}`;
}

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

export function relativeTime(value: string | Date) {
  const date = new Date(value);
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (Math.abs(seconds) < 60) return formatter.format(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  return formatter.format(Math.round(hours / 24), "day");
}
