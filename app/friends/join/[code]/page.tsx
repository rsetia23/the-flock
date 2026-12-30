import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/Chrome";
import { FriendJoin, FriendJoinLoading } from "@/components/FriendJoin";

// Invite links are private: keep them out of search results.
export const metadata: Metadata = { title: "Join a friend · The Flock", robots: { index: false, follow: false } };

// The code comes from the URL, which isn't known while prerendering: the shell is the loading sheep.
export default function FriendJoinPage() {
  return (
    <Suspense
      fallback={
        <Screen>
          <FriendJoinLoading />
        </Screen>
      }
    >
      <FriendJoin />
    </Suspense>
  );
}
