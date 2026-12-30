export type SearchResult = {
  title: string;
  url: string;
  cover: string | null;
  latestChapter: string | null;
};

export type Chapter = {
  name: string;
  url: string;
  number: number | null;
  date: string | null;
};

export type Series = {
  title: string;
  cover: string | null;
  sourceUrl: string;
  originalUrl: string;
  description: string | null;
  alternativeTitles: string[];
  author: string | null;
  artist: string | null;
  status: string | null;
  type: string | null;
  genres: string[];
  rating: number | null;
  chapterCount: number;
  chapters: Chapter[];
  usedMirror?: boolean;
  notice?: string;
};

export type ChapterPayload = {
  chapterUrl: string;
  originalUrl: string;
  imageCount: number;
  images: string[];
  title: string | null;
  usedMirror?: boolean;
};

export type LibraryEntry = {
  id: number;
  seriesUrl: string;
  title: string;
  cover: string | null;
  latestChapter: string | null;
  totalChapters: number | null;
  addedAt: string;
  updatedAt: string;
};

export type ProgressEntry = {
  id: number;
  seriesUrl: string;
  chapterUrl: string;
  chapterName: string;
  title: string;
  cover: string | null;
  page: number;
  totalPages: number;
  percent: number;
  updatedAt: string;
};

export function chapterNumber(name: string, url = ""): number | null {
  const value = `${name} ${url}`;
  const patterns = [
    /ch(?:apter|ap)?\.?\s*[-:]?\s*(\d+(?:\.\d+)?)/i,
    /episode\s*[-:]?\s*(\d+(?:\.\d+)?)/i,
    /(?:^|\D)(\d+(?:\.\d+)?)(?:\D|$)/,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match) return Number(match[1]);
  }
  return null;
}
