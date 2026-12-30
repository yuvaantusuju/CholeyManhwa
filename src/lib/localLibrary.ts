"use client";

import type { LibraryEntry, ProgressEntry } from "@/lib/types";

const LIBRARY_KEY = "choley.library.v2";
const PROGRESS_KEY = "choley.progress.v2";
const normalizeUrl = (value: string) => value.replace(/\/$/, "").toLowerCase();

export type LocalLibraryInput = Omit<LibraryEntry, "id" | "addedAt" | "updatedAt">;
export type LocalProgressInput = Omit<ProgressEntry, "id" | "updatedAt">;

function readItems<T>(key: string): T[] {
  try {
    const value = window.localStorage.getItem(key);
    if (!value) return [];
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed as T[] : [];
  } catch {
    return [];
  }
}

function writeItems<T>(key: string, items: T[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    throw new Error("Browser storage is unavailable or full. Check this site's storage permissions and try again.");
  }
}

export function listLibrary() {
  return readItems<LibraryEntry>(LIBRARY_KEY).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function saveLibraryItem(input: LocalLibraryInput) {
  const items = readItems<LibraryEntry>(LIBRARY_KEY);
  const existing = items.find((item) => normalizeUrl(item.seriesUrl) === normalizeUrl(input.seriesUrl));
  const now = new Date().toISOString();
  const item: LibraryEntry = {
    ...input,
    id: existing?.id ?? Date.now() + Math.floor(Math.random() * 1000),
    addedAt: existing?.addedAt ?? now,
    updatedAt: now,
  };
  const next = [item, ...items.filter((entry) => normalizeUrl(entry.seriesUrl) !== normalizeUrl(input.seriesUrl))];
  writeItems(LIBRARY_KEY, next);
  return item;
}

export function removeLibraryItem(seriesUrl: string) {
  const items = readItems<LibraryEntry>(LIBRARY_KEY);
  writeItems(LIBRARY_KEY, items.filter((item) => normalizeUrl(item.seriesUrl) !== normalizeUrl(seriesUrl)));
}

export function listReadingProgress(seriesUrl?: string) {
  return readItems<ProgressEntry>(PROGRESS_KEY)
    .filter((item) => !seriesUrl || normalizeUrl(item.seriesUrl) === normalizeUrl(seriesUrl))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function saveReadingProgress(input: LocalProgressInput) {
  try {
    const items = readItems<ProgressEntry>(PROGRESS_KEY);
    const existing = items.find((item) => normalizeUrl(item.seriesUrl) === normalizeUrl(input.seriesUrl));
    const totalPages = Math.max(1, Math.min(2000, Math.round(input.totalPages || 1)));
    const item: ProgressEntry = {
      ...input,
      id: existing?.id ?? Date.now() + Math.floor(Math.random() * 1000),
      page: Math.max(1, Math.min(totalPages, Math.round(input.page || 1))),
      totalPages,
      percent: Math.max(0, Math.min(100, Number(input.percent) || 0)),
      updatedAt: new Date().toISOString(),
    };
    const next = [item, ...items.filter((entry) => normalizeUrl(entry.seriesUrl) !== normalizeUrl(input.seriesUrl))];
    writeItems(PROGRESS_KEY, next.slice(0, 250));
    return item;
  } catch {
    // Reading must continue even when private browsing blocks local storage.
    return null;
  }
}
