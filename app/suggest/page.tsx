import type { Metadata } from "next";
import Link from "next/link";
import { Header, Screen } from "@/components/Chrome";
import { SuggestQuestion } from "@/components/SuggestQuestion";

export const metadata: Metadata = {
  title: "Suggest a question · The Flock",
  description: "Send The Flock a question for everyone to guess.",
};

export default function SuggestPage() {
  return (
    <Screen>
      <Header autoOpenHelp={false} />
      <article className="sticker mx-auto flex w-full max-w-xl flex-col gap-4 px-5 py-6 leading-relaxed md:px-8 md:py-8">
        <h2 className="font-display text-3xl font-bold">Suggest a question</h2>
        <p>
          The best questions have a real number for an answer, and most people have a hunch but don&apos;t know it.
          Like &ldquo;How many bones are in a giraffe&apos;s neck?&rdquo;
        </p>
        <SuggestQuestion />
        <Link href="/" className="btn btn-primary h-12 self-center px-6 text-lg">
          Back to the flock
        </Link>
      </article>
    </Screen>
  );
}
