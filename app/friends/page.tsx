import type { Metadata } from "next";
import { Friends } from "@/components/Friends";

export const metadata: Metadata = { title: "Friends · The Flock" };

export default function FriendsPage() {
  return <Friends />;
}
