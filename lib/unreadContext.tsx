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

// ─── Context shape ────────────────────────────────────────────────────────────

interface UnreadContextValue {
  /** userId → unread count */
  counts: Record<string, number>;
  clearUnread: (userId: string) => void;
}

const UnreadContext = createContext<UnreadContextValue>({
  counts: {},
  clearUnread: () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function UnreadProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useCurrentUser();
  const [counts, setCounts] = useState<Record<string, number>>({});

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
  };

  return (
    <UnreadContext.Provider value={{ counts, clearUnread }}>
      {children}
    </UnreadContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useUnread(): UnreadContextValue {
  return useContext(UnreadContext);
}
