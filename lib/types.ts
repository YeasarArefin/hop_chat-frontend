/** Shared frontend types (mirrors the backend types.ts over the wire) */

export type MessageType = "text" | "image";

export interface Message {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  /** base64 data-URL — present only when messageType === "image" */
  imageData?: string;
  messageType: MessageType;
  timestamp: string; // JSON serialises Date → string
  read: boolean;
  /**
   * Baked-in at save-time by the persistence layer.
   * `undefined` on live-session messages (use senderId comparison instead).
   * `true/false` on messages loaded from localStorage (UUIDs may have rotated).
   */
  _isOwn?: boolean;
}

export interface ChatRoom {
  id: string;
  participants: [string, string];
  messages: Message[];
  createdAt: string;
  unreadCount: Record<string, number>;
}

export interface ChatOpenAck {
  room: ChatRoom;
  otherUser: import("./userContext").UserInfo;
}

export interface MessageReceivePayload {
  message: Message;
  roomId: string;
}

export interface TypingIndicatorPayload {
  roomId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
}

export interface UserStatusPayload {
  userId: string;
  isOnline: boolean;
}

export interface ReadAckPayload {
  roomId: string;
  readBy: string;
}
