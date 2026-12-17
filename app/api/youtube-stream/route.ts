import { getYouTubeAudioStream, warmYouTube } from "@/lib/youtube";

/**
 * GET /api/youtube-stream?v=<videoId>
 *
 * Proxies a track's YouTube audio to the browser. The stream is extracted FRESH
 * here (not handed a URL from elsewhere) so the googlevideo fetch and the
 * deciphering happen inside this one server invocation — avoids the IP-binding
 * 403s you get when a URL deciphered on one host is fetched from another.
 *
 * YouTube serves SABR only (no static, Range-able googlevideo URL), so we get a
 * sequential audio ReadableStream. We still support seeking: a `Range: bytes=N-`
 * request is served by *skipping* the first N bytes of the fresh stream and
 * returning 206 with a correct Content-Range — the whole file is never buffered.
 *
 * Fail → 502.
 */
export const maxDuration = 300;

function parseRange(header: string | null, total: number): { start: number; end: number } | null {
  if (!header || !total) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  if (start < 0) start = 0;
  if (end >= total) end = total - 1;
  if (start > end) return null;
  return { start, end };
}

/**
 * Wrap the SABR stream so it (a) skips the first `start` bytes and (b) stops
 * after `wanted` bytes — turning a from-zero sequential stream into a Range
 * response without buffering the whole thing.
 */
function sliceStream(
  source: ReadableStream<Uint8Array>,
  start: number,
  wanted: number,
): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let skipped = 0;
  let emitted = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (emitted < wanted) {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          let chunk = value;
          // Drop bytes before `start`.
          if (skipped < start) {
            const drop = Math.min(start - skipped, chunk.length);
            skipped += drop;
            chunk = chunk.subarray(drop);
            if (chunk.length === 0) continue;
          }
          // Trim the tail so we emit exactly `wanted` bytes.
          const remaining = wanted - emitted;
          if (chunk.length > remaining) chunk = chunk.subarray(0, remaining);
          emitted += chunk.length;
          controller.enqueue(chunk);
          return;
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
    cancel(reason) {
      reader.cancel(reason).catch(() => {});
    },
  });
}

// recently played songs, kept whole in memory: a repeat play (or another visitor, or a seek) is served
// instantly instead of re-extracting from YouTube, which takes 5-10 s every time
type Cached = { buf: Uint8Array<ArrayBuffer>; mime: string; at: number };
const songs = new Map<string, Cached>();
const MAX_SONGS = 24;
function remember(id: string, c: Cached) {
  songs.set(id, c);
  if (songs.size > MAX_SONGS) songs.delete(songs.keys().next().value!);
}
function serveCached(c: Cached, rangeHeader: string | null) {
  const total = c.buf.length;
  const range = parseRange(rangeHeader, total);
  const headers: Record<string, string> = { "Content-Type": c.mime, "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (range) {
    const body = c.buf.slice(range.start, range.end + 1);
    return new Response(body, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${range.start}-${range.end}/${total}`, "Content-Length": String(body.length) },
    });
  }
  return new Response(c.buf, { status: 200, headers: { ...headers, "Content-Length": String(total) } });
}
// pass the stream through to the browser while keeping a copy; store it once it's complete
function tee(id: string, source: ReadableStream<Uint8Array>, mime: string, expected: number) {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = source.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          if (!expected || size === expected) {
            const buf = new Uint8Array(new ArrayBuffer(size));
            let o = 0;
            for (const p of parts) {
              buf.set(p, o);
              o += p.length;
            }
            remember(id, { buf, mime, at: Date.now() });
          }
          controller.close();
          return;
        }
        parts.push(value);
        size += value.length;
        controller.enqueue(value);
      } catch (err) {
        controller.error(err);
      }
    },
    cancel(reason) {
      reader.cancel(reason).catch(() => {});
    },
  });
}

export async function GET(request: Request) {
  // Kill switch — mirrors /api/youtube-audio. YOUTUBE_FALLBACK=off disables the tier.
  if (/^(off|0|false|no)$/i.test(process.env.YOUTUBE_FALLBACK || "")) {
    return new Response("youtube fallback disabled", { status: 503 });
  }
  const { searchParams } = new URL(request.url);
  // ?warm=1: build the YouTube session now, so the first real stream starts fast
  if (searchParams.get("warm")) {
    await warmYouTube();
    return new Response(null, { status: 204 });
  }
  const videoId = (searchParams.get("v") || "").trim();
  if (!videoId) return new Response("missing v", { status: 400 });
  const hit = songs.get(videoId);
  if (hit) return serveCached(hit, request.headers.get("range"));
  // ?prime=1: extract the song into memory now (my picks, when Sound opens), send nothing back
  const prime = !!searchParams.get("prime");

  let audio;
  try {
    audio = await getYouTubeAudioStream(videoId);
  } catch (error) {
    console.error("[youtube-stream] extract error:", error);
    audio = null;
  }
  if (!audio) return new Response("stream unavailable", { status: 502 });

  const { stream, mime, contentLength } = audio;
  if (prime) {
    const r = tee(videoId, stream, mime || "audio/mp4", contentLength).getReader();
    while (!(await r.read()).done);
    return new Response(null, { status: 204 });
  }
  const range = parseRange(request.headers.get("range"), contentLength);

  const baseHeaders: Record<string, string> = {
    "Content-Type": mime || "audio/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };

  try {
    if (range && contentLength) {
      const wanted = range.end - range.start + 1;
      return new Response(sliceStream(stream, range.start, wanted), {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes ${range.start}-${range.end}/${contentLength}`,
          "Content-Length": String(wanted),
        },
      });
    }
    return new Response(tee(videoId, stream, mime || "audio/mp4", contentLength), {
      status: 200,
      headers: contentLength
        ? { ...baseHeaders, "Content-Length": String(contentLength) }
        : baseHeaders,
    });
  } catch (error) {
    console.error("[youtube-stream] proxy error:", error);
    return new Response("stream error", { status: 502 });
  }
}
