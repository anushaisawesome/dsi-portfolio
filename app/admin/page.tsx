import AdminClient from "./AdminClient";

export const metadata = { title: "guestbook admin", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminClient />;
}
