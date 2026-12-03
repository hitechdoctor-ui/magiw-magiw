"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Deterrent against casual copying of product photos: blocks the right-click
 * menu ("Save image as…") and drag-to-desktop on images. It cannot stop
 * screenshots — no website can — it only removes the one-click save routes.
 * The admin area is left untouched so uploads and previews work normally.
 */
export function ImageProtection() {
  const pathname = usePathname();
  const enabled = !pathname?.startsWith("/admin");

  useEffect(() => {
    if (!enabled) return;
    const block = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement || target instanceof HTMLPictureElement) {
        event.preventDefault();
      }
    };
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
    };
  }, [enabled]);

  return null;
}
