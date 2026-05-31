"use client";

import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useUnread } from "@/lib/unreadContext";
import type { UserInfo } from "@/lib/userContext";
import { avatarGradient, cn, genderMeta } from "@/lib/utils";
import { useRouter } from "next/navigation";

interface UserCardProps {
  user: UserInfo;
  index?: number;
  layout?: "grid" | "list";
}

const DELAY_CLASSES = [
  "",
  "[animation-delay:60ms]",
  "[animation-delay:120ms]",
  "[animation-delay:180ms]",
  "[animation-delay:240ms]",
  "[animation-delay:300ms]",
];

export function UserCard({ user, index = 0, layout = "grid" }: UserCardProps) {
  const router = useRouter();
  const { counts } = useUnread();

  const gradient = avatarGradient(user.name);
  const gender   = genderMeta(user.gender);
  const initial  = user.name.charAt(0).toUpperCase();
  const delay    = DELAY_CLASSES[Math.min(index, DELAY_CLASSES.length - 1)];
  const unread   = counts[user.id] ?? 0;

  // ── List row ───────────────────────────────────────────────────────────────
  if (layout === "list") {
    return (
      <button
        onClick={() => router.push(`/chat/${user.id}`)}
        className={cn(
          "group relative flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left",
          "bg-card border border-border",
          "hover:border-ring/40 hover:shadow-md hover:shadow-violet-500/5",
          "transition-all duration-200 active:scale-[0.995]",
          "animate-fade-up",
          delay
        )}
      >
        {/* Hover glow */}
        <div className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-300 bg-gradient-to-r from-violet-600/5 to-blue-600/5 group-hover:opacity-100" />

        {/* Avatar */}
        <div className="relative shrink-0">
          <div
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full",
              "bg-gradient-to-br text-white text-sm font-bold shadow-md ring-2 ring-background",
              gradient
            )}
          >
            {initial}
          </div>
          {/* Online dot */}
          <span
            className={cn(
              "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-card",
              user.isOnline ? "bg-emerald-500" : "bg-zinc-400"
            )}
          />
        </div>

        {/* Info */}
        <div className="flex flex-1 items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-foreground truncate">
            {user.name}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">{user.age} yrs</span>
          <Badge className={cn("shrink-0 text-[10px] py-0 px-1.5", gender.className)}>
            {gender.label}
          </Badge>
        </div>

        {/* Right: unread + chevron */}
        <div className="flex shrink-0 items-center gap-2">
          {unread > 0 && (
            <span
              className={cn(
                "flex h-5 min-w-5 items-center justify-center rounded-full px-1",
                "gradient-brand text-[10px] font-bold text-white ring-2 ring-background",
                "animate-fade-in"
              )}
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" />
        </div>
      </button>
    );
  }

  // ── Grid card (default) ────────────────────────────────────────────────────
  return (
    <button
      onClick={() => router.push(`/chat/${user.id}`)}
      className={cn(
        "group relative flex flex-col items-center gap-3 rounded-xl p-5 text-center",
        "bg-card border border-border",
        "hover:border-ring/40 hover:shadow-lg hover:shadow-violet-500/5",
        "transition-all duration-200 active:scale-[0.97]",
        "animate-fade-up",
        delay
      )}
    >
      {/* Hover gradient glow overlay */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-300",
          "bg-gradient-to-br from-violet-600/5 to-blue-600/5",
          "group-hover:opacity-100"
        )}
      />

      {/* Avatar with online dot + unread badge */}
      <div className="relative">
        <div
          className={cn(
            "flex h-14 w-14 items-center justify-center rounded-full",
            "bg-gradient-to-br text-white text-xl font-bold shadow-md",
            "ring-2 ring-background",
            gradient
          )}
        >
          {initial}
        </div>

        {/* Online status dot */}
        <span
          className={cn(
            "absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full ring-2 ring-card",
            user.isOnline ? "bg-emerald-500" : "bg-zinc-400"
          )}
        />

        {/* Unread badge */}
        {unread > 0 && (
          <span
            className={cn(
              "absolute -top-1 -right-1",
              "flex h-5 min-w-5 items-center justify-center rounded-full px-1",
              "gradient-brand text-[10px] font-bold text-white",
              "ring-2 ring-background",
              "animate-fade-in"
            )}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </div>

      {/* User info */}
      <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
        <span className="text-sm font-semibold text-foreground truncate w-full">
          {user.name}
        </span>
        <span className="text-xs text-muted-foreground">{user.age} yrs</span>
        <Badge className={cn("mt-0.5 text-[10px]", gender.className)}>
          {gender.label}
        </Badge>
      </div>
    </button>
  );
}
