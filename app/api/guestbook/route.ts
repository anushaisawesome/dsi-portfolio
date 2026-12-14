import { connection } from "next/server";
import { addMessage, deleteMessage, listMessages } from "@/lib/guestbookStore";

export async function GET() {
  await connection();
  try {
    return Response.json({ messages: await listMessages() });
  } catch (e) {
    return Response.json({ messages: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (typeof body?.name !== "string" || typeof body?.png !== "string") return Response.json({ error: "bad request" }, { status: 400 });
    const msg = await addMessage(body);
    return Response.json({ message: msg });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 400 });
  }
}

// deleting needs the admin key (only I have it)
export async function DELETE(req: Request) {
  const key = req.headers.get("x-admin-key");
  if (!key || key !== process.env.GUESTBOOK_ADMIN_KEY) return Response.json({ error: "no" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "missing id" }, { status: 400 });
  return Response.json({ deleted: await deleteMessage(id) });
}
