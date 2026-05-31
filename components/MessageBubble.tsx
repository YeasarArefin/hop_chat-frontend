"use client";

import { useState, useEffect, useCallback } from "react";
import { Check, CheckCheck, X, ZoomIn, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Message } from "@/lib/types";

// ── Lightbox ──────────────────────────────────────────────────────────────────

interface LightboxProps {
  src: string;
  onClose: () => void;
}

function Lightbox({ src, onClose }: LightboxProps) {
  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className={cn(
          "absolute right-4 top-4 z-10",
          "flex h-9 w-9 items-center justify-center rounded-full",
          "bg-white/10 text-white backdrop-blur-sm",
          "hover:bg-white/20 transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        )}
        aria-label="Close image"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Image — stopPropagation so clicking on the image doesn't close */}
      <img
        src={src}
        alt="Full size"
        className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}

// ── MessageBubble ─────────────────────────────────────────────────────────────

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  showName?: boolean;
}

export function MessageBubble({ message, isOwn, showName }: MessageBubbleProps) {
  const [lightboxOpen, setLightboxOpen]   = useState(false);
  const [imgLoaded,    setImgLoaded]       = useState(false);
  const [imgError,     setImgError]        = useState(false);

  const isImage = message.messageType === "image";

  const time = new Date(message.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const openLightbox  = useCallback(() => setLightboxOpen(true),  []);
  const closeLightbox = useCallback(() => setLightboxOpen(false), []);

  return (
    <>
      {lightboxOpen && message.imageData && (
        <Lightbox src={message.imageData} onClose={closeLightbox} />
      )}

      <div
        className={cn(
          "group flex max-w-[78%] flex-col gap-1",
          isOwn ? "self-end items-end" : "self-start items-start"
        )}
      >
        {/* Sender name (first bubble in a group from them) */}
        {showName && !isOwn && (
          <span className="ml-1 text-[11px] font-medium text-muted-foreground">
            {message.senderName}
          </span>
        )}

        {/* ── Bubble shell ── */}
        <div
          className={cn(
            "relative break-words rounded-2xl text-sm leading-relaxed overflow-hidden",
            isOwn
              ? "gradient-brand text-white rounded-br-sm shadow-md shadow-violet-500/10"
              : "bg-card border border-border text-foreground rounded-bl-sm",
            // Padding: tighter when showing an image
            isImage ? "p-1.5" : "px-4 py-2.5"
          )}
        >
          {/* ── Image content ── */}
          {isImage && message.imageData && (
            <div className="relative group/img">
              {/* Loading skeleton */}
              {!imgLoaded && !imgError && (
                <div className="h-48 w-56 animate-pulse rounded-xl bg-black/20" />
              )}

              {/* Error state */}
              {imgError && (
                <div className="flex h-24 w-48 flex-col items-center justify-center gap-1.5 rounded-xl bg-black/20 text-white/70">
                  <AlertCircle className="h-5 w-5" />
                  <span className="text-xs">Image failed to load</span>
                </div>
              )}

              {/* The image itself */}
              {!imgError && (
                <img
                  src={message.imageData}
                  alt="Shared image"
                  className={cn(
                    "block max-h-72 max-w-xs rounded-xl object-cover cursor-zoom-in",
                    "transition-opacity duration-300",
                    imgLoaded ? "opacity-100" : "sr-only"
                  )}
                  onLoad={() => setImgLoaded(true)}
                  onError={() => { setImgLoaded(true); setImgError(true); }}
                  onClick={openLightbox}
                />
              )}

              {/* Zoom overlay hint */}
              {imgLoaded && !imgError && (
                <div
                  className={cn(
                    "pointer-events-none absolute inset-0 rounded-xl",
                    "flex items-center justify-center",
                    "bg-black/0 group-hover/img:bg-black/25",
                    "transition-colors duration-200"
                  )}
                >
                  <ZoomIn
                    className={cn(
                      "h-7 w-7 text-white drop-shadow-lg",
                      "opacity-0 group-hover/img:opacity-100",
                      "transition-opacity duration-200"
                    )}
                  />
                </div>
              )}
            </div>
          )}

          {/* ── Text / caption ── */}
          {message.text && (
            <p className={cn(isImage && "px-2.5 pb-1.5 pt-2 text-sm")}>
              {message.text}
            </p>
          )}
        </div>

        {/* ── Meta row (timestamp + read receipt) — visible on hover ── */}
        <div className="flex items-center gap-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          <span className="text-[10px] text-muted-foreground">{time}</span>
          {isOwn && (
            message.read
              ? <CheckCheck className="h-3 w-3 text-blue-400" aria-label="Read" />
              : <Check      className="h-3 w-3 text-muted-foreground" aria-label="Sent" />
          )}
        </div>
      </div>
    </>
  );
}
