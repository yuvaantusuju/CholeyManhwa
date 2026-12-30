import { NextResponse } from "next/server";
import { fetchPage, SOURCE_BASE, SourceError } from "@/lib/source";
import { parseSearchResults } from "@/lib/parsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = String(new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length < 2) {
    return NextResponse.json({ success: false, query, results: [], error: "Enter at least 2 characters." }, { status: 400 });
  }
  if (query.length > 100) {
    return NextResponse.json({ success: false, query, results: [], error: "Keep searches under 100 characters." }, { status: 400 });
  }
  try {
    let page;
    try {
      page = await fetchPage(`${SOURCE_BASE}/search/?s=${encodeURIComponent(query)}`);
    } catch {
      page = await fetchPage(`${SOURCE_BASE}/?s=${encodeURIComponent(query)}&post_type=wp-manga`);
    }
    const results = parseSearchResults(page.html, page.finalUrl || SOURCE_BASE);
    return NextResponse.json({ success: true, query, count: results.length, results, source: "toongod.cc" });
  } catch (error) {
    const blocked = error instanceof SourceError && error.code === "SOURCE_BLOCKED";
    return NextResponse.json({
      success: false,
      query,
      results: [],
      error: blocked
        ? "ToonGod is temporarily unavailable. Try again, or paste a direct series link on the home page."
        : error instanceof Error ? error.message : "Search failed.",
    }, { status: blocked ? 502 : 500 });
  }
}
