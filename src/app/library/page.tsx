import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { LibraryView } from "@/components/LibraryView";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = { title: "My library" };

export default function LibraryPage() {
  return <><SiteHeader /><LibraryView /><Footer /></>;
}
