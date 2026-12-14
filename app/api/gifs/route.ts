// GIF search through Giphy (the key stays on the server). Needs GIPHY_API_KEY in the Vercel project.
export async function GET(req: Request) {
  const key = process.env.GIPHY_API_KEY;
  if (!key) return Response.json({ error: "no-key", gifs: [] }, { status: 503 });
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 50) ?? "";
  const endpoint = q
    ? `https://api.giphy.com/v1/gifs/search?api_key=${key}&q=${encodeURIComponent(q)}&limit=8&rating=pg-13`
    : `https://api.giphy.com/v1/gifs/trending?api_key=${key}&limit=8&rating=pg-13`;
  const data = await fetch(endpoint).then((r) => r.json());
  const gifs = (data.data ?? []).map((g: { id: string; images: { fixed_height_small: { url: string; width: string; height: string } } }) => ({
    id: g.id,
    url: g.images.fixed_height_small.url,
    w: Number(g.images.fixed_height_small.width),
    h: Number(g.images.fixed_height_small.height),
  }));
  return Response.json({ gifs });
}
