import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { assertSafeRemoteUrl, fetchPage, SourceError } from "@/lib/source";
import { extractChapters, parseSeries } from "@/lib/parsers";
import type { Chapter } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ajaxChapters(seriesUrl: string): Promise<Chapter[]> {
  try {
    const ajaxUrl = `${seriesUrl.replace(/\/?$/, "/")}ajax/chapters/`;
    const page = await fetchPage(ajaxUrl, {
      method: "POST",
      body: "",
      timeout: 20_000,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        Origin: new URL(seriesUrl).origin,
        Referer: seriesUrl,
      },
    });
    return extractChapters(cheerio.load(page.html), page.finalUrl || seriesUrl);
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  const originalUrl = String(new URL(request.url).searchParams.get("url") ?? "").trim();
  if (!originalUrl) return NextResponse.json({ error: "Paste a series URL first." }, { status: 400 });
  try {
    await assertSafeRemoteUrl(originalUrl);
    const page = await fetchPage(originalUrl);
    let chapters = extractChapters(cheerio.load(page.html), page.finalUrl);
    if (!chapters.length) chapters = await ajaxChapters(page.finalUrl);
    const series = parseSeries(page.html, page.finalUrl, originalUrl);
    if (!chapters.length) {
      return NextResponse.json({ ...series, chapterCount: 0, chapters: [], error: "No chapters were found. Use a full series page, not a chapter or homepage." }, { status: 422 });
    }
    return NextResponse.json({
      ...series,
      chapterCount: chapters.length,
      chapters,
      usedMirror: page.usedMirror,
      notice: page.usedMirror ? `The primary host was unavailable, so Choley used ${new URL(page.finalUrl).host}.` : undefined,
    });
  } catch (error) {
    const blocked = error instanceof SourceError && error.code === "SOURCE_BLOCKED";
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Failed to parse this series.",
      code: blocked ? "SOURCE_BLOCKED" : "PARSE_ERROR",
    }, { status: blocked ? 502 : 500 });
  }
}
