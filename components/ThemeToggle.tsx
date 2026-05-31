"use client";

import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Avoid hydration mismatch — only render after client mount
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="h-9 w-9" />;

  const isDark = theme === "dark";

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "relative flex h-9 w-16 items-center rounded-full p-1",
        "border border-border",
        "bg-muted transition-colors duration-300",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      {/* Track */}
      <span
        className={cn(
          "absolute inset-1 rounded-full transition-all duration-300",
          isDark
            ? "translate-x-0 bg-gradient-to-r from-violet-600/30 to-blue-600/30"
            : "translate-x-7 bg-gradient-to-r from-amber-400/30 to-orange-400/30"
        )}
        style={{ width: "calc(50% - 2px)" }}
      />

      {/* Icons */}
      <span className="relative z-10 flex w-full items-center justify-between px-0.5">
        <Moon
          className={cn(
            "h-3.5 w-3.5 transition-all duration-300",
            isDark ? "text-violet-400 scale-110" : "text-muted-foreground scale-90 opacity-50"
          )}
        />
        <Sun
          className={cn(
            "h-3.5 w-3.5 transition-all duration-300",
            !isDark ? "text-amber-400 scale-110" : "text-muted-foreground scale-90 opacity-50"
          )}
        />
      </span>
    </button>
  );
}
