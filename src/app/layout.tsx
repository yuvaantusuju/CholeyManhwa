import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CholeyManhwa — Read beyond the scroll", template: "%s · CholeyManhwa" },
  description: "A beautiful, ad-free way to discover and read manhwa online. Search ToonGod, save your library, and pick up on the exact panel you left.",
};

export const viewport: Viewport = {
  themeColor: "#f2f0e9",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
