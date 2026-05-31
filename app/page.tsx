"use client";

import { JoinForm } from "@/components/JoinForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useCurrentUser } from "@/lib/userContext";
import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function JoinPage() {
  const { currentUser, hydrating } = useCurrentUser();
  const router = useRouter();

  // If already logged in, skip straight to users
  useEffect(() => {
    if (!hydrating && currentUser) {
      router.replace("/users");
    }
  }, [hydrating, currentUser, router]);

  if (hydrating) return null; // Avoid flash before sessionStorage is read

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4">

      {/* ── Ambient background gradient ── */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
      >
        {/* Top-left violet orb */}
        <div className="absolute -top-48 -left-48 h-96 w-96 rounded-full bg-violet-600/10 blur-3xl dark:bg-violet-600/8" />
        {/* Bottom-right blue orb */}
        <div className="absolute -bottom-48 -right-48 h-96 w-96 rounded-full bg-blue-600/10 blur-3xl dark:bg-blue-600/8" />
      </div>

      {/* ── Theme toggle ── */}
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>

      {/* ── Card ── */}
      <div className="w-full max-w-sm animate-fade-up">
        {/* Header */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl gradient-brand shadow-lg shadow-violet-500/20">
            <MessageCircle className="h-7 w-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              <span className="text-foreground">Hop </span>
              <span className="gradient-text">to </span>
              <span className="text-foreground">Hop</span>
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Connect with strangers. No signup, no history.
            </p>
          </div>
        </div>

        {/* Form card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xl shadow-black/5 dark:shadow-black/30 card-glow">
          <JoinForm />
        </div>
      </div>
    </div>
  );
}
