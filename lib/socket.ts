import { io, type Socket } from "socket.io-client";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";

let socket: Socket | null = null;

/**
 * Whether the current browser tab has successfully completed a `user:join`
 * handshake in this JavaScript session (i.e. since the last page load).
 *
 * Reset to `false` when the socket disconnects — so after any network drop
 * or page reload the next caller knows it must re-join before opening a chat.
 */
let _hasJoinedSession = false;

export function hasJoinedSession(): boolean {
  return _hasJoinedSession;
}

export function markJoinedSession(): void {
  _hasJoinedSession = true;
}

export function clearJoinedSession(): void {
  _hasJoinedSession = false;
}

/**
 * Returns the singleton Socket.IO client.
 * Safe to call multiple times — always returns the same instance.
 */
export function getSocket(): Socket {
  if (typeof window === "undefined") {
    throw new Error("getSocket() must only be called in the browser");
  }
  if (!socket) {
    socket = io(BACKEND_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      console.log("[socket] connected:", socket?.id);
    });
    socket.on("disconnect", (reason) => {
      console.log("[socket] disconnected:", reason);
      // Clear the session flag so whoever needs to act next knows to re-join.
      clearJoinedSession();
    });
    socket.on("connect_error", (err) => {
      console.error("[socket] connection error:", err.message);
    });
  }
  return socket;
}

/**
 * Connect (or no-op if already connected) and return the socket.
 */
export function connectSocket(): Socket {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}
