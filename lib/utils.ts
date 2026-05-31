import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes safely (handles conflicts + conditionals) */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Pick a deterministic gradient class from a name initial */
export function avatarGradient(name: string): string {
  const gradients = [
    "from-violet-600 to-indigo-500",
    "from-blue-600 to-cyan-500",
    "from-emerald-600 to-teal-500",
    "from-rose-600 to-pink-500",
    "from-amber-500 to-orange-500",
    "from-fuchsia-600 to-purple-500",
  ];
  const idx = (name.charCodeAt(0) ?? 0) % gradients.length;
  return gradients[idx];
}

/** Gender display label + badge color */
export function genderMeta(gender: string): { label: string; className: string } {
  switch (gender) {
    case "male":
      return { label: "Male", className: "bg-blue-500/15 text-blue-400 border-blue-500/20" };
    case "female":
      return { label: "Female", className: "bg-pink-500/15 text-pink-400 border-pink-500/20" };
    case "other":
      return { label: "Other", className: "bg-violet-500/15 text-violet-400 border-violet-500/20" };
    default:
      return { label: "—", className: "bg-muted text-muted-foreground border-border" };
  }
}
