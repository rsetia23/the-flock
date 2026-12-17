import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import { themeScript } from "@/lib/client/theme";
import "./globals.css";

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

// Link previews need an absolute image URL. On Vercel, fall back to the production domain.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "The Flock: a daily crowd-guessing game",
  description:
    "A daily crowd-guessing game. Five questions. Don't guess the answer, guess what everyone else guesses.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Extensions like Dark Reader, and our theme script (data-theme), set
    // attributes on <html> before React loads.
    <html lang="en" suppressHydrationWarning className={`${fredoka.variable} ${nunito.variable} antialiased`}>
      <head>
        {/* Sets data-theme before first paint so dark mode never flashes light. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        {/* Seasonal background (winter snow, New Year's confetti and fireworks), hidden by CSS outside the seasons. */}
        <div className="season-fx" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        {children}
      </body>
    </html>
  );
}
