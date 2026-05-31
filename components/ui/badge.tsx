import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "outline";
}

function Badge({ className, variant = "outline", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5",
        "text-xs font-medium border",
        "transition-colors",
        variant === "default"
          ? "bg-muted text-muted-foreground border-border"
          : "bg-transparent border-current",
        className
      )}
      {...props}
    />
  );
}

export { Badge };
