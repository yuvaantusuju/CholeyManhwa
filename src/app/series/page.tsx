import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SeriesView } from "@/components/SeriesView";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = { title: "Series" };

export default async function SeriesPage({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const { url = "" } = await searchParams;
  return <><SiteHeader /><SeriesView key={url} url={url} /><Footer /></>;
}
