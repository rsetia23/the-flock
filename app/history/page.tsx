import type { Metadata } from "next";
import { History } from "@/components/History";

export const metadata: Metadata = { title: "Your past days · The Flock" };

export default function HistoryPage() {
  return <History />;
}
