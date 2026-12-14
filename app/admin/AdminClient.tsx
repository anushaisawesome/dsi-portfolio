"use client";

// My guestbook moderation page: paste the admin key once, then delete anything I don't want up.
import { useEffect, useState } from "react";

type Msg = { id: string; name: string; ts: number; pic: string; attach?: { kind: string; url: string } };

export default function AdminClient() {
  const [key, setKey] = useState(() => {
    try {
      return typeof window === "undefined" ? "" : (localStorage.getItem("gb-admin") ?? "");
    } catch {
      return "";
    }
  });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [note, setNote] = useState("");

  const load = () =>
    fetch("/api/guestbook", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setMsgs((j.messages as Msg[]).reverse()));

  useEffect(() => {
    void fetch("/api/guestbook", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setMsgs((j.messages as Msg[]).reverse()));
  }, []);

  const remove = async (id: string) => {
    const r = await fetch(`/api/guestbook?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-admin-key": key } });
    setNote(r.ok ? "deleted" : "wrong key?");
    if (r.ok) void load();
  };

  return (
    <main style={{ padding: 16, maxWidth: 640, margin: "0 auto", color: "#eee", font: "14px system-ui", overflow: "auto", height: "100vh" }}>
      <h1 style={{ fontSize: 18 }}>guestbook</h1>
      <input
        type="password"
        placeholder="admin key"
        value={key}
        onChange={(e) => {
          setKey(e.target.value);
          try {
            localStorage.setItem("gb-admin", e.target.value);
          } catch {}
        }}
        style={{ width: "100%", padding: 8, margin: "8px 0", font: "inherit" }}
      />
      <p>{note || `${msgs.length} messages, newest first`}</p>
      {msgs.map((m) => (
        <div key={m.id} style={{ display: "flex", gap: 8, alignItems: "center", margin: "8px 0", background: "#222", padding: 8, borderRadius: 6 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.pic} alt="" width={232} style={{ background: "#fff" }} />
          {m.attach && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={m.attach.url} alt="" height={60} />
          )}
          <div style={{ flex: 1 }}>
            <b>{m.name}</b>
            <br />
            {new Date(m.ts).toLocaleString("en-GB")}
          </div>
          <button onClick={() => remove(m.id)} style={{ padding: "6px 10px" }}>
            delete
          </button>
        </div>
      ))}
    </main>
  );
}
