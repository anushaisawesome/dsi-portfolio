// Shared guestbook storage on Vercel Blob. Each message is a small JSON file plus its picture.
import { del, list, put } from "@vercel/blob";

export type Attach = { kind: "gif" | "photo"; url: string; w: number; h: number };
export type Message = { id: string; name: string; ts: number; pic: string; attach?: Attach };

const MSG = "gb/msg/";

export async function listMessages(limit = 40): Promise<Message[]> {
  const { blobs } = await list({ prefix: MSG, limit: 1000 });
  const newest = blobs.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt)).slice(0, limit);
  const msgs = await Promise.all(
    newest.map(async (b) => {
      try {
        return (await fetch(b.url, { cache: "no-store" }).then((r) => r.json())) as Message;
      } catch {
        return null;
      }
    }),
  );
  return msgs.filter((m): m is Message => !!m).sort((a, b) => a.ts - b.ts);
}

function dataUrlToBuffer(dataUrl: string) {
  const m = /^data:(image\/(png|jpeg|gif|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("bad image");
  return { type: m[1], ext: m[2] === "jpeg" ? "jpg" : m[2], buf: Buffer.from(m[3], "base64") };
}

export async function addMessage(input: {
  name: string;
  png: string;
  attach?: { kind: "gif"; url: string; w: number; h: number } | { kind: "photo" | "upload"; data: string; w: number; h: number };
}) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const pic = dataUrlToBuffer(input.png);
  if (pic.buf.length > 300_000) throw new Error("drawing too big");
  const picBlob = await put(`gb/img/${id}.png`, pic.buf, { access: "public", contentType: "image/png" });
  let attach: Attach | undefined;
  if (input.attach?.kind === "gif") {
    if (!/^https:\/\/media\d?\.giphy\.com\//.test(input.attach.url)) throw new Error("gif must come from giphy");
    attach = { kind: "gif", url: input.attach.url, w: input.attach.w, h: input.attach.h };
  } else if (input.attach) {
    const f = dataUrlToBuffer(input.attach.data);
    if (f.buf.length > 3_000_000) throw new Error("image too big (3 MB max)");
    const b = await put(`gb/att/${id}.${f.ext}`, f.buf, { access: "public", contentType: f.type });
    attach = { kind: f.ext === "gif" ? "gif" : "photo", url: b.url, w: input.attach.w, h: input.attach.h };
  }
  const msg: Message = { id, name: input.name.slice(0, 10) || "guest", ts: Date.now(), pic: picBlob.url, attach };
  await put(`${MSG}${id}.json`, JSON.stringify(msg), { access: "public", contentType: "application/json", addRandomSuffix: false });
  return msg;
}

export async function deleteMessage(id: string) {
  const { blobs } = await list({ prefix: "gb/" });
  const mine = blobs.filter((b) => b.pathname.includes(id)).map((b) => b.url);
  if (mine.length) await del(mine);
  return mine.length;
}
