import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/Chrome";
import { LatePlay, LatePlayLoading } from "@/components/LatePlay";

export const metadata: Metadata = { title: "Play a past day · The Flock" };

// The date comes from the URL, which isn't known while prerendering: the shell is the loading sheep.
export default function LatePlayPage() {
  return (
    <Suspense
      fallback={
        <Screen>
          <LatePlayLoading />
        </Screen>
      }
    >
      <LatePlay />
    </Suspense>
  );
}
