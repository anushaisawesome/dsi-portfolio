// Full-song playback for the Sound app, the same ladder as LinerNotes: SoundCloud (free uploads)
// -> YouTube (everything else) -> 30 s Deezer preview. Every tier reaches the browser as audio it
// can analyse, so the live visualiser always has something to react to.
// Speed: SoundCloud and YouTube are searched at the same time, results are remembered, and
// ?warm=1 lets the page get the slow first-time setup done before anyone picks a song.
import { searchSoundCloudTrack, soundCloudStream, warmSoundCloud } from "@/lib/soundcloud";
import { resolveYouTubeAudio, warmYouTube } from "@/lib/youtube";

export const maxDuration = 60;

const youtubeEnabled = () => !/^(off|0|false|no)$/i.test(process.env.YOUTUBE_FALLBACK || "");

type Found = { source: "soundcloud" | "youtube"; url: string; protocol: "hls" | "progressive"; link?: string } | { source: null };
const memo = new Map<string, { at: number; v: Found }>();
const MEMO_TTL = 20 * 60 * 1000; // SoundCloud's signed links don't last much longer

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  if (p.get("warm")) {
    await Promise.allSettled([warmSoundCloud(), youtubeEnabled() ? warmYouTube() : null]);
    return new Response(null, { status: 204 });
  }
  const track = (p.get("track") || "").trim();
  const artist = (p.get("artist") || "").trim();
  const d = Number(p.get("duration"));
  const durationSec = Number.isFinite(d) && d > 0 ? d : undefined;
  if (!track) return Response.json({ source: null });

  const key = `${track}|${artist}|${durationSec ?? ""}`.toLowerCase();
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_TTL) return reply(hit.v);

  const sc = (async (): Promise<Found | null> => {
    const t = await searchSoundCloudTrack(track, artist, durationSec);
    const s = t ? await soundCloudStream(t.trackId) : null;
    return s && t ? { source: "soundcloud", url: s.url, protocol: s.protocol, link: t.url } : null;
  })();
  const yt = (async (): Promise<Found | null> => {
    if (!youtubeEnabled()) return null;
    const m = await resolveYouTubeAudio(track, artist.split(",")[0], durationSec);
    return m ? { source: "youtube", url: `/api/youtube-stream?v=${encodeURIComponent(m.videoId)}`, protocol: "progressive" } : null;
  })();
  const [a, b] = await Promise.allSettled([sc, yt]);
  const found: Found =
    (a.status === "fulfilled" && a.value) || (b.status === "fulfilled" && b.value) || { source: null };
  if (a.status === "rejected") console.error("[music/full] soundcloud", a.reason);
  if (b.status === "rejected") console.error("[music/full] youtube", b.reason);
  memo.set(key, { at: Date.now(), v: found });
  return reply(found);
}

function reply(v: Found) {
  // YouTube answers point at our own stream route (stable), so the CDN can keep them for a day;
  // SoundCloud's are signed and short-lived
  const cache =
    v.source === "youtube" ? "public, s-maxage=86400, stale-while-revalidate=604800" : v.source ? "public, s-maxage=600" : "no-store";
  return Response.json(v, { headers: { "Cache-Control": cache } });
}
