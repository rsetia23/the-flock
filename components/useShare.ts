"use client";

import { useState } from "react";

export type ShareState = "idle" | "copied" | "shared" | "failed";

/** Phones with a share sheet get "Share"; everywhere else the button copies. */
const hasShareSheet = () =>
  window.matchMedia("(pointer: coarse)").matches && typeof navigator.share === "function";

/**
 * Share or copy some text. Only use in components mounted after the API has
 * loaded (client-side), so reading `window` can't cause a hydration mismatch.
 */
export function useShare() {
  const [state, setState] = useState<ShareState>("idle");
  const [shareSheet] = useState(hasShareSheet);

  const share = async (text: string) => {
    if (shareSheet) {
      try {
        await navigator.share({ text });
        setState("shared");
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // user closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return { state, shareSheet, share };
}
