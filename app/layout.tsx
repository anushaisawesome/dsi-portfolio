import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "anushaisawesome",
  description: "Anusha Upadhyay's portfolio, on a wine-red DSi XL.",
  // keep the site out of search results until launch (remove this line when sharing it publicly)
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0c0a0f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
