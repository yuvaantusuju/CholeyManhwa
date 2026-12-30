import { NextResponse } from "next/server";
import { fetchPage, SOURCE_BASE, SourceError } from "@/lib/source";
import { parseSearchResults } from "@/lib/parsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestedPage = Number(new URL(request.url).searchParams.get("page") ?? 1);
  const pageNumber = Number.isInteger(requestedPage) ? Math.min(10, Math.max(1, requestedPage)) : 1;
  const target = pageNumber === 1 ? SOURCE_BASE : `${SOURCE_BASE}/page/${pageNumber}/`;
  try {
    const page = await fetchPage(target);
    const results = parseSearchResults(page.html, page.finalUrl || SOURCE_BASE, 36);
    if (!results.length) {
      return NextResponse.json({ success: false, results: [], error: "The source page loaded, but no series cards were found. Try search instead." }, { status: 422 });
    }
    return NextResponse.json({ success: true, count: results.length, results, page: pageNumber, source: "toongod.cc" });
  } catch (error) {
    const blocked = error instanceof SourceError && error.code === "SOURCE_BLOCKED";
    return NextResponse.json({
      success: false,
      results: [],
      error: blocked ? "Live discovery is temporarily blocked by the source. Search may still work, or try again shortly." : "Live discovery could not be loaded.",
    }, { status: blocked ? 502 : 500 });
  }
}
