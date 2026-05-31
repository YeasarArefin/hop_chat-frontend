"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          // Layout
          "flex h-10 w-full rounded-lg px-3.5 py-2",
          // Colors
          "bg-input border border-border",
          "text-foreground placeholder:text-muted-foreground",
          // Text
          "text-sm",
          // Focus
          "transition-colors duration-150",
          "focus:outline-none focus:ring-2 focus:ring-ring/60 focus:border-ring/50",
          // File input reset
          "file:border-0 file:bg-transparent file:text-sm file:font-medium",
          // Disabled
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
