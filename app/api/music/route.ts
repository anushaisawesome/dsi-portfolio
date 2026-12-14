// Song search for the Sound app, the same source LinerNotes uses for previews: Deezer
// (keyless, plain MP3 30 s previews the browser can analyse). Deezer's API has no CORS, so it goes through here.
type DeezerTrack = {
  id: number;
  title: string;
  duration: number;
  preview: string;
  artist: { name: string };
  album: { cover_small: string; cover_medium: string };
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 80).trim();
  if (!q) return Response.json({ tracks: [] });
  try {
    const data = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=12`).then((r) => r.json());
    const tracks = ((data.data ?? []) as DeezerTrack[])
      .filter((t) => t.preview)
      .map((t) => ({ id: t.id, title: t.title, artist: t.artist.name, preview: t.preview, cover: t.album.cover_medium, duration: t.duration }));
    return Response.json({ tracks });
  } catch {
    return Response.json({ tracks: [], error: "search failed" }, { status: 502 });
  }
}
