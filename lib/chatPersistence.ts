/**
 * localStorage-based chat persistence.
 *
 * Rooms are stored under two namespaces:
 *   STABLE_KEY  — `anonchat_chats_v2`
 *                 Primary store, keyed by a stable string derived from
 *                 participant names+ages. Survives page reloads because it
 *                 does NOT depend on the server-assigned UUIDs.
 *
 *   TEMP_KEY    — `anonchat_chats_temp`
 *                 Temporary store, keyed by runtime roomId.
 *                 Used to buffer background messages that arrive while the
 *                 ChatWindow is unmounted (before we know the stable key).
 *                 Migrated into the stable store when the room is opened.
 *
 * `_isOwn` is embedded on every persisted message at save-time so that
 * "mine vs theirs" rendering still works after a reload (UUIDs rotate).
 */

import type { Message } from "./types";
import type { UserInfo } from "./userContext";
import { clearDeviceId } from "./deviceStore";

// ── Constants ─────────────────────────────────────────────────────────────────

const STABLE_KEY   = "anonchat_chats_v2";
const TEMP_KEY     = "anonchat_chats_temp";
const MAX_MSGS     = 150;   // hard cap per room
const MAX_ROOMS    = 30;    // LRU eviction beyond this

// ── Types ─────────────────────────────────────────────────────────────────────

/** A `Message` with an ownership flag baked in at save-time. */
export type PersistedMessage = Message & { _isOwn: boolean };

export interface PersistedRoom {
  stableKey:    string;
  otherUser:    UserInfo;
  myName:       string;
  messages:     PersistedMessage[];
  lastActivity: number; // Unix ms — used for LRU eviction
}

type StableStore = Record<string, PersistedRoom>;   // stableKey → room
type TempStore   = Record<string, PersistedMessage[]>; // roomId  → messages

// ── Key builder ───────────────────────────────────────────────────────────────

/**
 * Derives a stable, session-independent key for a conversation.
 * The key is symmetric (A↔B gives the same result).
 */
export function buildStableKey(
  myName: string, myAge: number,
  theirName: string, theirAge: number,
): string {
  const a = `${myName.trim().toLowerCase()}_${myAge}`;
  const b = `${theirName.trim().toLowerCase()}_${theirAge}`;
  return [a, b].sort().join("__");
}

// ── Raw I/O ───────────────────────────────────────────────────────────────────

function readStable(): StableStore {
  try {
    const raw = localStorage.getItem(STABLE_KEY);
    return raw ? (JSON.parse(raw) as StableStore) : {};
  } catch { return {}; }
}

function writeStable(data: StableStore): void {
  try {
    localStorage.setItem(STABLE_KEY, JSON.stringify(data));
  } catch {
    // QuotaExceededError — attempt recovery in order of invasiveness
    pruneAllImages(data);
    try {
      localStorage.setItem(STABLE_KEY, JSON.stringify(data));
      return;
    } catch { /* fall through */ }

    evictOldestRoom(data);
    try {
      localStorage.setItem(STABLE_KEY, JSON.stringify(data));
    } catch {
      console.error("[chatPersistence] storage quota exhausted after pruning");
    }
  }
}

function readTemp(): TempStore {
  try {
    const raw = localStorage.getItem(TEMP_KEY);
    return raw ? (JSON.parse(raw) as TempStore) : {};
  } catch { return {}; }
}

function writeTemp(data: TempStore): void {
  try {
    localStorage.setItem(TEMP_KEY, JSON.stringify(data));
  } catch {
    localStorage.removeItem(TEMP_KEY); // temp is expendable
  }
}

// ── Internal helpers ──────────────────────────────────────────────────────────

/** Replace all imageData fields with a placeholder to free space. */
function pruneAllImages(data: StableStore): void {
  for (const room of Object.values(data)) {
    for (const msg of room.messages) {
      if (msg.imageData) {
        msg.imageData = undefined;
        if (!msg.text) msg.text = "[image removed — storage limit reached]";
      }
    }
  }
}

/** Remove the single room with the oldest lastActivity. */
function evictOldestRoom(data: StableStore): void {
  let oldestKey: string | null = null;
  let oldestTime = Infinity;
  for (const [key, room] of Object.entries(data)) {
    if (room.lastActivity < oldestTime) { oldestTime = room.lastActivity; oldestKey = key; }
  }
  if (oldestKey) delete data[oldestKey];
}

/** Keep at most MAX_ROOMS entries, evicting oldest first. */
function capRooms(data: StableStore): void {
  const entries = Object.entries(data);
  if (entries.length <= MAX_ROOMS) return;
  entries.sort(([, a], [, b]) => a.lastActivity - b.lastActivity);
  for (let i = 0; i < entries.length - MAX_ROOMS; i++) {
    delete data[entries[i][0]];
  }
}

// ── Merge utility (exported — used by ChatWindow) ─────────────────────────────

/**
 * Combine two message arrays:
 *  - deduplicate by `id`
 *  - sort ascending by timestamp
 *  - newer version wins on conflict (b overrides a)
 */
export function mergeMessages(
  a: PersistedMessage[],
  b: PersistedMessage[],
): PersistedMessage[] {
  const map = new Map<string, PersistedMessage>();
  for (const m of a) map.set(m.id, m);
  for (const m of b) map.set(m.id, m); // b wins on conflict
  return Array.from(map.values()).sort(
    (x, y) => new Date(x.timestamp).getTime() - new Date(y.timestamp).getTime(),
  );
}

// ── Public API ────────────────────────────────────────────────────────────────

/** Get a persisted room by stable key. Returns `null` if not found. */
export function getRoom(stableKey: string): PersistedRoom | null {
  return readStable()[stableKey] ?? null;
}

/**
 * Scan all rooms for one whose `otherUser.id` matches the given userId.
 * Used to show cached history when the server says "user not found".
 */
export function findRoomByUserId(userId: string): PersistedRoom | null {
  const data = readStable();
  for (const room of Object.values(data)) {
    if (room.otherUser.id === userId) return room;
  }
  return null;
}

/** Get all rooms sorted newest-first (for a future "recent chats" list). */
export function getAllRooms(): PersistedRoom[] {
  return Object.values(readStable()).sort(
    (a, b) => b.lastActivity - a.lastActivity,
  );
}

/**
 * Save/update a full room. Merges incoming messages with any already stored.
 * Call this on `chat:open` response after computing the stable key.
 */
export function saveRoom(
  stableKey: string,
  myName: string,
  otherUser: UserInfo,
  messages: PersistedMessage[],
): void {
  const data    = readStable();
  const existing = data[stableKey];
  const merged  = mergeMessages(existing?.messages ?? [], messages).slice(-MAX_MSGS);

  data[stableKey] = {
    stableKey,
    otherUser,
    myName,
    messages:     merged,
    lastActivity: Date.now(),
  };

  capRooms(data);
  writeStable(data);
}

/**
 * Fast-path append for a single new message.
 * Silently no-ops if the room doesn't exist yet (caller must saveRoom first).
 */
export function appendMessage(stableKey: string, message: PersistedMessage): void {
  const data = readStable();
  const room = data[stableKey];
  if (!room) return;
  if (room.messages.some(m => m.id === message.id)) return; // dedup

  room.messages.push(message);
  if (room.messages.length > MAX_MSGS) room.messages = room.messages.slice(-MAX_MSGS);
  room.lastActivity = Date.now();
  writeStable(data);
}

/**
 * Buffer a background message (received while ChatWindow is unmounted).
 * Keyed by `roomId` — migrated to stable store when the room opens.
 */
export function saveTempMessage(roomId: string, message: PersistedMessage): void {
  const temp = readTemp();
  if (!temp[roomId]) temp[roomId] = [];
  if (temp[roomId].some(m => m.id === message.id)) return;
  temp[roomId].push(message);
  if (temp[roomId].length > 60) temp[roomId] = temp[roomId].slice(-60);
  writeTemp(temp);
}

/** Read buffered background messages for a given roomId. */
export function getTempMessages(roomId: string): PersistedMessage[] {
  return readTemp()[roomId] ?? [];
}

/**
 * Move all temp messages for `roomId` into the stable room `stableKey`.
 * Call this once after `saveRoom` is completed for a newly opened chat.
 */
export function migrateTempMessages(roomId: string, stableKey: string): void {
  const temp = readTemp();
  const msgs = temp[roomId];
  if (!msgs || msgs.length === 0) return;

  const data = readStable();
  const room = data[stableKey];
  if (!room) return;

  room.messages = mergeMessages(room.messages, msgs).slice(-MAX_MSGS);
  room.lastActivity = Date.now();

  delete temp[roomId];
  writeStable(data);
  writeTemp(temp);
}

/**
 * Nuke everything — call on sign-out.
 * Removes all chat history, the user session, and the device ID so the
 * next sign-in creates a completely fresh identity on the server.
 */
export function clearAllChatData(): void {
  localStorage.removeItem(STABLE_KEY);
  localStorage.removeItem(TEMP_KEY);
  localStorage.removeItem("anonchat_user");
  clearDeviceId();
}
