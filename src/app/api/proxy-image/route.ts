import { NextResponse } from "next/server";
import { assertSafeRemoteUrl, fetchBinary, SourceError } from "@/lib/source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const imageUrl = String(params.get("url") ?? "").trim();
  const referer = String(params.get("referer") ?? "").trim();
  if (!imageUrl) return NextResponse.json({ error: "Missing image URL." }, { status: 400 });
  try {
    await assertSafeRemoteUrl(imageUrl);
    if (referer) await assertSafeRemoteUrl(referer);
    const { buffer, contentType } = await fetchBinary(imageUrl, referer || undefined);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType || "image/jpeg",
        "Cache-Control": "public, max-age=86400, immutable",
        "Content-Length": String(buffer.length),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const blocked = error instanceof SourceError && ["SOURCE_BLOCKED", "INVALID_URL"].includes(error.code);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to load image." }, { status: blocked ? 403 : 502 });
  }
}
