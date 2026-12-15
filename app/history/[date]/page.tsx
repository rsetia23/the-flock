import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/Chrome";
import { PastDay, PastDayLoading } from "@/components/PastDay";

export const metadata: Metadata = { title: "A past day · The Flock" };

// The date comes from the URL, which isn't known while prerendering: the shell is the loading sheep.
export default function PastDayPage() {
  return (
    <Suspense
      fallback={
        <Screen>
          <PastDayLoading />
        </Screen>
      }
    >
      <PastDay />
    </Suspense>
  );
}
