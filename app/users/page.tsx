"use client";

import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { UserList } from "@/components/UserList";
import { clearAllChatData } from "@/lib/chatPersistence";
import { getDeviceId } from "@/lib/deviceStore";
import { connectSocket, markJoinedSession } from "@/lib/socket";
import { useCurrentUser } from "@/lib/userContext";
import { avatarGradient, cn } from "@/lib/utils";
import { AlertTriangle, LogOut, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import NotificationDropdown from "@/components/NotificationDropdown";
import { useEffect, useState } from "react";

export default function UsersPage() {
  const { currentUser, setCurrentUser, hydrating } = useCurrentUser();
  const router = useRouter();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // ── Auth guard ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!hydrating && !currentUser) router.replace("/");
  }, [hydrating, currentUser, router]);

  // ── Re-join on reload (localStorage has the user, but socket is brand-new) ─
  useEffect(() => {
    if (!currentUser) return;

    const socket = connectSocket();

    const doJoin = () => {
      socket.emit(
        "user:join",
        {
          name: currentUser.name,
          age: currentUser.age,
          gender: currentUser.gender,
          deviceId: getDeviceId(),
        },
        (ack: { user: typeof currentUser; }) => {
          // Server either restored the same UUID (reconnect) or assigned a new one (fresh join).
          // Either way, update context so socketId and other fields stay fresh.
          setCurrentUser(ack.user);
          markJoinedSession();
        },
      );
    };

    socket.on("connect", doJoin);
    if (socket.connected) {
      doJoin();
    }

    return () => { socket.off("connect", doJoin); };
  }, [currentUser, setCurrentUser]);

  // ── Sign-out (with confirmation) ──────────────────────────────────────────
  const confirmSignOut = () => {
    const socket = connectSocket();
    if (currentUser) {
      socket.emit("user:signout", { userId: currentUser.id });
    }
    socket.disconnect();
    clearAllChatData();   // nukes localStorage: chats + user key
    setCurrentUser(null);
    router.replace("/");
  };

  if (hydrating || !currentUser) return null;

  const gradient = avatarGradient(currentUser.name);
  const initial = currentUser.name.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen">
      {/* ── Ambient background ── */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-32 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-violet-600/6 blur-3xl dark:bg-violet-600/5" />
      </div>

      {/* ══ SIGN-OUT CONFIRMATION MODAL ══════════════════════════════════════ */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            className={cn(
              "w-80 rounded-2xl border border-border bg-card p-6 shadow-2xl",
              "animate-fade-up"
            )}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Icon */}
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-500/10">
              <AlertTriangle className="h-5 w-5 text-rose-400" />
            </div>

            <h3 className="text-base font-semibold text-foreground">
              Sign out?
            </h3>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              All your chat history saved on this device will be{" "}
              <span className="font-medium text-foreground">
                permanently deleted
              </span>
              . This cannot be undone.
            </p>

            <div className="mt-5 flex gap-2.5">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowLogoutConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={confirmSignOut}
              >
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-brand">
              <MessageCircle className="h-4 w-4 text-white" />
            </div>
            <span className="text-base font-bold">
              <span className="text-foreground">Hop </span>
              <span className="gradient-text">to </span>
              <span className="text-foreground">Hop</span>
            </span>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white",
                  "bg-gradient-to-br",
                  gradient
                )}
              >
                {initial}
              </div>
              <span className="hidden text-sm font-medium text-foreground sm:block">
                {currentUser.name}
              </span>
            </div>

            <span className="text-border">|</span>
            <ThemeToggle />
            <NotificationDropdown />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowLogoutConfirm(true)}
              title="Sign out"
              className="text-muted-foreground hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* ── Main content ── */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8 animate-fade-in">
          <h2 className="text-xl font-semibold text-foreground">People Online</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Click anyone to start a private chat
          </p>
        </div>
        <UserList />
      </main>
    </div>
  );
}
