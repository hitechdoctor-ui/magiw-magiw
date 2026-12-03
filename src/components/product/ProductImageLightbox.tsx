"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";

type LightboxCopy = {
  close: string;
  previous: string;
  next: string;
  zoomIn: string;
  zoomOut: string;
  hint: string;
};

type ProductImageLightboxProps = {
  images: string[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  altFor: (index: number) => string;
  copy: LightboxCopy;
};

const ZOOM_SCALE = 2.5;
const MAX_SCALE = 4;
const SWIPE_THRESHOLD = 50;

type View = { scale: number; x: number; y: number };
const RESET: View = { scale: 1, x: 0, y: 0 };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Full-screen product photo viewer.
 * - Click / tap toggles zoom at the pointer; drag pans while zoomed.
 * - Pinch to zoom on touch screens; swipe or ←/→ to change photo; Esc closes.
 */
export function ProductImageLightbox({
  images,
  index,
  onIndexChange,
  onClose,
  altFor,
  copy,
}: ProductImageLightboxProps) {
  const [view, setView] = useState<View>(RESET);
  const [viewFor, setViewFor] = useState(index);
  const [interacting, setInteracting] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Reset zoom whenever the photo changes (state adjusted during render).
  if (viewFor !== index) {
    setViewFor(index);
    setView(RESET);
  }

  const count = images.length;
  const go = useCallback(
    (delta: number) => onIndexChange((index + delta + count) % count),
    [count, index, onIndexChange],
  );

  // Keyboard, scroll lock and focus management.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [go, onClose]);

  const clampView = useCallback((next: View): View => {
    const stage = stageRef.current;
    if (!stage || next.scale <= 1) return RESET;
    const maxX = ((next.scale - 1) * stage.clientWidth) / 2;
    const maxY = ((next.scale - 1) * stage.clientHeight) / 2;
    return {
      scale: next.scale,
      x: clamp(next.x, -maxX, maxX),
      y: clamp(next.y, -maxY, maxY),
    };
  }, []);

  /** Zooms so the point under (clientX, clientY) stays under the pointer. */
  const zoomAt = useCallback(
    (clientX: number, clientY: number, scale: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const px = clientX - rect.left - rect.width / 2;
      const py = clientY - rect.top - rect.height / 2;
      setView((prev) => {
        const ratio = scale / prev.scale;
        return clampView({
          scale,
          x: px - (px - prev.x) * ratio,
          y: py - (py - prev.y) * ratio,
        });
      });
    },
    [clampView],
  );

  // Pointer tracking for pan, pinch, tap and swipe.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    startView: View;
    moved: boolean;
    pinchDistance?: number;
  }>({ startX: 0, startY: 0, startView: RESET, moved: false });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setInteracting(true);
    const g = gesture.current;
    if (pointers.current.size === 1) {
      g.startX = event.clientX;
      g.startY = event.clientY;
      g.startView = view;
      g.moved = false;
      g.pinchDistance = undefined;
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.pinchDistance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      g.startView = view;
      g.moved = true;
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;

    if (pointers.current.size === 2 && g.pinchDistance) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const scale = clamp((g.startView.scale * distance) / g.pinchDistance, 1, MAX_SCALE);
      zoomAt((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, scale);
      return;
    }

    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) g.moved = true;
    if (g.startView.scale > 1) {
      setView(clampView({ ...g.startView, x: g.startView.x + dx, y: g.startView.y + dy }));
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    const g = gesture.current;
    if (pointers.current.size > 0) return;
    setInteracting(false);

    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;

    // Swipe between photos when not zoomed.
    if (g.startView.scale === 1 && g.moved && !g.pinchDistance) {
      if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
      return;
    }
    if (g.moved) return;

    // Tap / click toggles zoom at the pointer.
    if (view.scale > 1) setView(RESET);
    else zoomAt(event.clientX, event.clientY, ZOOM_SCALE);
  };

  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && Math.abs(event.deltaY) < 1) return;
    const scale = clamp(view.scale * (event.deltaY < 0 ? 1.15 : 1 / 1.15), 1, MAX_SCALE);
    zoomAt(event.clientX, event.clientY, scale);
  };

  const zoomed = view.scale > 1;
  const toggleButtonZoom = () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (zoomed) {
      setView(RESET);
      return;
    }
    const rect = stage.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 3, ZOOM_SCALE);
  };

  const iconButton =
    "flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9a962]";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={altFor(index)}
      className="fixed inset-0 z-[200] flex flex-col bg-[#0b0a09] text-white"
    >
      <div className="flex items-center justify-between px-4 py-3 sm:px-6">
        <p className="text-[11px] uppercase tracking-[0.28em] text-white/60 tabular-nums">
          {index + 1} / {count}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleButtonZoom}
            aria-label={zoomed ? copy.zoomOut : copy.zoomIn}
            className={iconButton}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4M8 11h6" />
              {!zoomed && <path d="M11 8v6" />}
            </svg>
          </button>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className={iconButton}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stageRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          className={`absolute inset-0 touch-none select-none overflow-hidden ${
            zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
          }`}
        >
          <div
            className="relative h-full w-full motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out"
            style={{
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
              transitionDuration: interacting ? "0ms" : undefined,
            }}
          >
            <Image
              key={images[index]}
              src={images[index]!}
              alt={altFor(index)}
              fill
              priority
              quality={92}
              sizes="100vw"
              draggable={false}
              className="pointer-events-none object-contain"
            />
          </div>
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={copy.previous}
              className={`${iconButton} absolute left-3 top-1/2 -translate-y-1/2 sm:left-6`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={copy.next}
              className={`${iconButton} absolute right-3 top-1/2 -translate-y-1/2 sm:right-6`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </>
        )}
      </div>

      <p className="px-4 py-3 text-center text-[10px] uppercase tracking-[0.24em] text-white/45">
        {copy.hint}
      </p>
    </div>,
    document.body,
  );
}
