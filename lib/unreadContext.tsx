"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { getSocket } from "./socket";
import { getActiveChat } from "./activeChatStore";
import { useCurrentUser } from "./userContext";
import { saveTempMessage } from "./chatPersistence";
import type { Message } from "./types";

// ─── Notification sound (Web Audio API) ──────────────────────────────────────

function playNotificationSound() {
  try {
    const ctx = new AudioContext();

    const playTone = (freq: number, startTime: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    // Two-tone soft ding: high note then slightly lower
    playTone(880, ctx.currentTime, 0.25, 0.35);
    playTone(660, ctx.currentTime + 0.18, 0.3, 0.2);

    // Close the context after the sound finishes to free resources
    setTimeout(() => ctx.close(), 700);
  } catch {
    // AudioContext not available (e.g. SSR) — silently ignore
  }
}

// ─── Context shape ────────────────────────────────────────────────────────────

interface UnreadContextValue {
  /** userId → unread count */
  counts: Record<string, number>;
  /** userId → sender name */
  names: Record<string, string>;
  /** userId → last message snippet */
  lastMessages: Record<string, string>;
  /** Total unread across all senders */
  totalUnreadCount: number;
  /** List of notification objects for UI */
  notifications: { userId: string; name: string; snippet: string; count: number }[];
  clearUnread: (userId: string) => void;
}

const UnreadContext = createContext<UnreadContextValue>({
  counts: {},
  names: {},
  lastMessages: {},
  totalUnreadCount: 0,
  notifications: [],
  clearUnread: () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function UnreadProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useCurrentUser();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [lastMessages, setLastMessages] = useState<Record<string, string>>({});

  useEffect(() => {
    let socket;
    try {
      socket = getSocket();
    } catch {
      return;
    }

    const handler = ({ message, roomId }: { message: Message; roomId: string }) => {
      const isOwn = message.senderId === currentUser?.id;

      // ── Persist every message to the temp store (background buffer) ──────
      // ChatWindow will migrate these into the stable room on open.
      // Dedup is handled inside saveTempMessage.
      saveTempMessage(roomId, { ...message, _isOwn: isOwn });

      // ── Unread count update ──────────────────────────────────────────────
      if (isOwn) return;                          // don't count our own echo
      if (message.senderId === getActiveChat()) return; // currently viewing this chat

      // Update name and snippet maps
      setNames((prev) => ({ ...prev, [message.senderId]: message.senderName }));
      const snippet = message.text?.trim() ? message.text.trim() : "[image]";
      setLastMessages((prev) => ({ ...prev, [message.senderId]: snippet }));

      playNotificationSound();

      setCounts((prev) => ({
        ...prev,
        [message.senderId]: (prev[message.senderId] ?? 0) + 1,
      }));
    };

    socket.on("message:receive", handler);
    return () => {
      socket.off("message:receive", handler);
    };
  }, [currentUser]);

  const clearUnread = (userId: string) => {
    setCounts((prev) => ({ ...prev, [userId]: 0 }));
    setNames((prev) => {
      const { [userId]: _, ...rest } = prev;
      return rest;
    });
    setLastMessages((prev) => {
      const { [userId]: _, ...rest } = prev;
      return rest;
    });
  };

  const totalUnreadCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const notifications = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([userId, count]) => ({
      userId,
      name: names[userId] ?? "",
      snippet: lastMessages[userId] ?? "",
      count,
    }));

  return (
    <UnreadContext.Provider
      value={{
        counts,
        names,
        lastMessages,
        totalUnreadCount,
        notifications,
        clearUnread,
      }}
    >
      {children}
    </UnreadContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useUnread(): UnreadContextValue {
  return useContext(UnreadContext);
}
