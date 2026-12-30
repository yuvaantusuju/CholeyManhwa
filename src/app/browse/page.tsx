import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { BrowseView } from "@/components/BrowseView";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = { title: "Discover series" };

export default async function BrowsePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  return <><SiteHeader /><BrowseView initialQuery={q} /><Footer /></>;
}
