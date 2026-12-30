import type { Metadata } from "next";
import { ReaderExperience } from "@/components/ReaderExperience";

export const metadata: Metadata = { title: "Online reader", robots: { index: false } };

export default async function ReadPage({ searchParams }: { searchParams: Promise<{ url?: string; series?: string; title?: string; chapter?: string; cover?: string }> }) {
  const params = await searchParams;
  return (
    <ReaderExperience
      key={params.url}
      chapterUrl={params.url ?? ""}
      seriesUrl={params.series}
      seriesTitle={params.title}
      chapterName={params.chapter}
      cover={params.cover}
    />
  );
}
