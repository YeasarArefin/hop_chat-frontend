/**
 * Module-level store that tracks which userId's chat window is currently open.
 * Used by UnreadProvider to skip counting messages from the active conversation.
 * No React involved — just a mutable variable so reads are synchronous.
 */

let activeChatUserId: string | null = null;

export function setActiveChat(userId: string | null): void {
  activeChatUserId = userId;
}

export function getActiveChat(): string | null {
  return activeChatUserId;
}
