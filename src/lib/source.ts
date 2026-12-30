export const SOURCE_NAME = "ToonGod";
export const SOURCE_BASE = "https://www.toongod.cc";
export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MIRRORS: Record<string, string[]> = {
  "www.toongod.org": ["www.toongod.cc", "toongod.cc"],
  "toongod.org": ["www.toongod.cc", "toongod.cc"],
  "www.toongod.com": ["www.toongod.cc", "toongod.cc"],
  "toongod.com": ["www.toongod.cc", "toongod.cc"],
  "www.toongod.cc": ["toongod.cc", "www.toongod.org"],
  "toongod.cc": ["www.toongod.cc", "www.toongod.org"],
};

export type RemotePage = {
  html: string;
  finalUrl: string;
  originalUrl: string;
  usedMirror: boolean;
};

export class SourceError extends Error {
  code: "SOURCE_BLOCKED" | "INVALID_URL" | "NOT_FOUND" | "FETCH_ERROR";

  constructor(message: string, code: SourceError["code"] = "FETCH_ERROR") {
    super(message);
    this.name = "SourceError";
    this.code = code;
  }
}

function isPrivateIpv4(hostname: string) {
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

function isPrivateAddress(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isPrivateIpv4(host)) return true;
  if (host.includes(":")) {
    return host === "::1" || host === "::" || host.startsWith("fc") || host.startsWith("fd") ||
      host.startsWith("fe8") || host.startsWith("fe9") || host.startsWith("fea") || host.startsWith("feb") ||
      /^::ffff:(127\.|10\.|192\.168\.|169\.254\.)/.test(host);
  }
  return false;
}

export async function assertSafeRemoteUrl(input: string) {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new SourceError("Enter a complete, valid URL.", "INVALID_URL");
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new SourceError("Only HTTP and HTTPS links are supported.", "INVALID_URL");
  }
  if (parsed.username || parsed.password) {
    throw new SourceError("Authenticated URLs are not supported.", "INVALID_URL");
  }
  const host = parsed.hostname.toLowerCase();
  if (["localhost", "localhost.localdomain", "metadata.google.internal"].includes(host) || host.endsWith(".local")) {
    throw new SourceError("Local URLs are not supported.", "INVALID_URL");
  }
  if (isPrivateAddress(host)) {
    throw new SourceError("Private network URLs are not supported.", "INVALID_URL");
  }
  return parsed;
}

export function absoluteUrl(base: string, href?: string | null) {
  if (!href) return null;
  try {
    return new URL(href, base).href;
  } catch {
    return null;
  }
}

function mirrorCandidates(input: string) {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return [input];
  }
  const hosts = [parsed.host, ...(MIRRORS[parsed.host] ?? [])];
  return [...new Set(hosts)].map((host) => {
    const url = new URL(parsed.href);
    url.host = host;
    url.protocol = "https:";
    return url.href;
  });
}

function headersFor(url: string, extra: Record<string, string> = {}) {
  let origin = "https://www.google.com";
  try {
    origin = new URL(url).origin;
  } catch {
    // The URL is validated by the caller.
  }
  return {
    "User-Agent": USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Upgrade-Insecure-Requests": "1",
    Referer: `${origin}/`,
    ...extra,
  };
}

function isChallenge(html: string, status: number) {
  const lower = html.toLowerCase();
  return ((status === 403 || status === 503) && html.length < 150_000) ||
    lower.includes("just a moment...") || lower.includes("cf-chl-") ||
    lower.includes("checking your browser before accessing") || lower.includes("attention required! | cloudflare");
}

export async function fetchPage(
  inputUrl: string,
  options: { method?: string; body?: string; timeout?: number; headers?: Record<string, string> } = {},
) {
  await assertSafeRemoteUrl(inputUrl);
  const candidates = mirrorCandidates(inputUrl);
  const errors: string[] = [];

  for (const candidate of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout ?? 24_000);
    try {
      const response = await fetch(candidate, {
        method: options.method ?? "GET",
        body: options.body,
        headers: headersFor(candidate, options.headers),
        redirect: "follow",
        signal: controller.signal,
        cache: "no-store",
      });
      const html = await response.text();
      if (isChallenge(html, response.status)) {
        errors.push(`${new URL(candidate).host}: anti-bot challenge`);
        continue;
      }
      if (response.status >= 400) {
        errors.push(`${new URL(candidate).host}: HTTP ${response.status}`);
        continue;
      }
      if (html.trim().length < 80) {
        errors.push(`${new URL(candidate).host}: empty response`);
        continue;
      }
      return {
        html,
        finalUrl: response.url || candidate,
        originalUrl: inputUrl,
        usedMirror: new URL(candidate).host !== new URL(inputUrl).host,
      } satisfies RemotePage;
    } catch (error) {
      errors.push(`${new URL(candidate).host}: ${error instanceof Error ? error.message : "request failed"}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new SourceError(
    `The source could not be reached. ${errors.join(" · ")}`,
    "SOURCE_BLOCKED",
  );
}

export async function fetchBinary(inputUrl: string, referer?: string) {
  await assertSafeRemoteUrl(inputUrl);
  if (referer) await assertSafeRemoteUrl(referer);
  let lastError: Error | null = null;

  for (const candidate of mirrorCandidates(inputUrl)) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25_000);
      try {
        const response = await fetch(candidate, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            Referer: referer || `${new URL(candidate).origin}/`,
          },
          redirect: "follow",
          signal: controller.signal,
          cache: "no-store",
        });
        if (response.status >= 400) throw new Error(`HTTP ${response.status}`);
        const contentType = response.headers.get("content-type") || "application/octet-stream";
        if (contentType.includes("text/html")) throw new Error("Image host returned HTML");
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length < 32) throw new Error("Image response was empty");
        if (buffer.length > 25 * 1024 * 1024) throw new Error("Image exceeds the 25 MB safety limit");
        return { buffer, contentType };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Image request failed");
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw new SourceError(lastError?.message || "Failed to load image.");
}
