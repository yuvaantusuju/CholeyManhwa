import { NextResponse } from "next/server";
import { assertSafeRemoteUrl, fetchPage, SourceError } from "@/lib/source";
import { extractPanels } from "@/lib/parsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const chapterUrl = String(new URL(request.url).searchParams.get("url") ?? "").trim();
  if (!chapterUrl) return NextResponse.json({ error: "Missing chapter URL." }, { status: 400 });
  try {
    await assertSafeRemoteUrl(chapterUrl);
    const page = await fetchPage(chapterUrl);
    const { images, title } = extractPanels(page.html, page.finalUrl);
    if (!images.length) {
      return NextResponse.json({ error: "No readable panels were found on this chapter page.", images: [] }, { status: 422 });
    }
    return NextResponse.json({
      chapterUrl: page.finalUrl,
      originalUrl: chapterUrl,
      imageCount: images.length,
      images,
      title,
      usedMirror: page.usedMirror,
    });
  } catch (error) {
    const blocked = error instanceof SourceError && error.code === "SOURCE_BLOCKED";
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Failed to load chapter.",
      code: blocked ? "SOURCE_BLOCKED" : "CHAPTER_ERROR",
    }, { status: blocked ? 502 : 500 });
  }
}
