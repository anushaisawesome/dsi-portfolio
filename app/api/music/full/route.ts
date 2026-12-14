// Full-song playback for the Sound app, the same ladder as LinerNotes: SoundCloud (free uploads)
// -> YouTube (everything else) -> 30 s Deezer preview. Every tier reaches the browser as audio it
// can analyse, so the live visualiser always has something to react to.
import { searchSoundCloudTrack, soundCloudStream } from "@/lib/soundcloud";
import { resolveYouTubeAudio } from "@/lib/youtube";

export const maxDuration = 60;

const youtubeEnabled = () => !/^(off|0|false|no)$/i.test(process.env.YOUTUBE_FALLBACK || "");

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const track = (p.get("track") || "").trim();
  const artist = (p.get("artist") || "").trim();
  const d = Number(p.get("duration"));
  const durationSec = Number.isFinite(d) && d > 0 ? d : undefined;
  if (!track) return Response.json({ source: null });

  try {
    const sc = await searchSoundCloudTrack(track, artist, durationSec);
    if (sc) {
      const s = await soundCloudStream(sc.trackId);
      if (s) return Response.json({ source: "soundcloud", url: s.url, protocol: s.protocol, link: sc.url });
    }
  } catch (e) {
    console.error("[music/full] soundcloud", e);
  }
  try {
    if (youtubeEnabled()) {
      const yt = await resolveYouTubeAudio(track, artist.split(",")[0], durationSec);
      if (yt) return Response.json({ source: "youtube", url: `/api/youtube-stream?v=${encodeURIComponent(yt.videoId)}`, protocol: "progressive" });
    }
  } catch (e) {
    console.error("[music/full] youtube", e);
  }
  return Response.json({ source: null });
}
