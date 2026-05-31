"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Send,
  Loader2,
  UserX,
  WifiOff,
  MessageCircle,
  ImagePlus,
  X,
  AlertCircle,
  Clock,
} from "lucide-react";
import { connectSocket, hasJoinedSession, markJoinedSession, clearJoinedSession } from "@/lib/socket";
import { getDeviceId } from "@/lib/deviceStore";
import { useCurrentUser, type UserInfo } from "@/lib/userContext";
import { setActiveChat } from "@/lib/activeChatStore";
import { useUnread } from "@/lib/unreadContext";
import {
  buildStableKey,
  saveRoom,
  appendMessage,
  getRoom,
  getTempMessages,
  migrateTempMessages,
  findRoomByUserId,
  mergeMessages,
  type PersistedMessage,
} from "@/lib/chatPersistence";
import { validateImageFile, compressImage, base64SizeLabel } from "@/lib/imageUtils";
import { MessageBubble } from "@/components/MessageBubble";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn, avatarGradient, genderMeta } from "@/lib/utils";
import type {
  Message,
  ChatRoom,
  MessageReceivePayload,
  TypingIndicatorPayload,
  UserStatusPayload,
  ReadAckPayload,
} from "@/lib/types";

interface ChatWindowProps {
  targetUserId: string;
}

/**
 * loading      — waiting for chat:open response
 * ready        — connected, live chat
 * user_left    — other user disconnected this session
 * offline_cache — server says user not found but we have localStorage history
 * error        — server error and no cache available
 */
type ChatStatus = "loading" | "ready" | "user_left" | "offline_cache" | "error";

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Tag a server Message with _isOwn so it can survive UUID rotation. */
function tagOwn(msg: Message, myId: string): PersistedMessage {
  return { ...msg, _isOwn: msg.senderId === myId };
}

/** Resolve isOwn for rendering — prefer _isOwn (persisted) over UUID compare. */
function resolveIsOwn(msg: Message, myId: string): boolean {
  return msg._isOwn !== undefined ? msg._isOwn : msg.senderId === myId;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ChatWindow({ targetUserId }: ChatWindowProps) {
  const router = useRouter();
  const { currentUser, setCurrentUser } = useCurrentUser();
  const { clearUnread } = useUnread();

  // ── Chat state ────────────────────────────────────────────────────────────
  const [chatStatus,    setChatStatus]    = useState<ChatStatus>("loading");
  const [errorMsg,      setErrorMsg]      = useState("");
  const [otherUser,     setOtherUser]     = useState<UserInfo | null>(null);
  const [messages,      setMessages]      = useState<PersistedMessage[]>([]);
  const [otherOnline,   setOtherOnline]   = useState(true);
  const [isOtherTyping, setIsOtherTyping] = useState(false);

  // ── Input state ───────────────────────────────────────────────────────────
  const [input,        setInput]        = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [imageFileName,setImageFileName]= useState("");
  const [imageSize,    setImageSize]    = useState("");
  const [imageError,   setImageError]   = useState("");
  const [compressing,  setCompressing]  = useState(false);

  // ── Refs ──────────────────────────────────────────────────────────────────
  const bottomRef      = useRef<HTMLDivElement>(null);
  const containerRef   = useRef<HTMLDivElement>(null);
  const roomIdRef      = useRef<string | null>(null);
  const stableKeyRef   = useRef<string | null>(null);  // set after chat:open
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef    = useRef(false);
  const inputRef       = useRef<HTMLInputElement>(null);
  const fileInputRef   = useRef<HTMLInputElement>(null);

  // ── Scroll helpers ────────────────────────────────────────────────────────
  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "instant" });
  }, []);

  const isNearBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }, []);

  // ── MOUNT: pre-load from localStorage immediately ─────────────────────────
  useEffect(() => {
    // Scan all persisted rooms for one whose otherUser.id matches the URL param.
    // This gives instant history display BEFORE the server responds.
    const cached = findRoomByUserId(targetUserId);
    if (cached) {
      setOtherUser(cached.otherUser);
      setMessages(cached.messages);
      // Don't change chatStatus yet — wait for server confirmation
      setTimeout(() => scrollToBottom(false), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUserId]);

  // ── SOCKET SETUP ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUser) return;

    setActiveChat(targetUserId);
    clearUnread(targetUserId);

    const socket = connectSocket();

    // Guard: prevent handleOpened from being processed twice when the effect
    // re-runs due to a setCurrentUser call triggered by a UUID-change reconnect.
    let chatOpenHandled = false;

    // ── chat:open response ───────────────────────────────────────────────
    // `sessionUserId` is captured once per effect run. If a reconnect changes
    // the UUID (server was restarted), this is updated before openChat() fires.
    let sessionUserId = currentUser.id;

    const handleOpened = (data: { room: ChatRoom; otherUser: UserInfo }) => {
      if (chatOpenHandled) return;
      chatOpenHandled = true;

      const stable = buildStableKey(
        currentUser.name, currentUser.age,
        data.otherUser.name, data.otherUser.age,
      );
      stableKeyRef.current = stable;
      roomIdRef.current    = data.room.id;

      // Tag server messages with _isOwn
      const serverMsgs = data.room.messages.map(m => tagOwn(m, sessionUserId));

      // Load from stable store + temp buffer + server — merge all three
      const storedRoom  = getRoom(stable);
      const tempMsgs    = getTempMessages(data.room.id);
      const merged      = mergeMessages(
        mergeMessages(storedRoom?.messages ?? [], tempMsgs),
        serverMsgs,
      );

      // Persist the merged result and clean up temp
      saveRoom(stable, currentUser.name, data.otherUser, merged);
      migrateTempMessages(data.room.id, stable);

      setOtherUser(data.otherUser);
      setOtherOnline(data.otherUser.isOnline);
      setMessages(merged);
      setChatStatus("ready");

      socket.emit("message:read", { roomId: data.room.id });
      setTimeout(() => scrollToBottom(false), 60);
      inputRef.current?.focus();
    };

    // ── open chat (called after user:join if needed) ──────────────────────
    const openChat = () => {
      socket.emit(
        "chat:open",
        { targetUserId },
        (ack: { room: ChatRoom; otherUser: UserInfo }) => handleOpened(ack),
      );
      socket.once("chat:opened", handleOpened);
    };

    // ── Server error ─────────────────────────────────────────────────────
    socket.once("error", (err: { message: string }) => {
      // If we already have cached messages, show them as offline history
      const cached = findRoomByUserId(targetUserId);
      if (cached) {
        setOtherUser(cached.otherUser);
        setMessages(cached.messages);
        setChatStatus("offline_cache");
        setTimeout(() => scrollToBottom(false), 60);
      } else {
        setErrorMsg(err.message ?? "Could not open this chat.");
        setChatStatus("error");
      }
    });

    // ── Rejoin helper — emit user:join then open chat ─────────────────────
    const rejoinThenOpen = () => {
      socket.emit(
        "user:join",
        {
          name:     currentUser.name,
          age:      currentUser.age,
          gender:   currentUser.gender,
          deviceId: getDeviceId(),
        },
        (ack: { user: UserInfo }) => {
          // Server either restored the old UUID or assigned a new one (restart case).
          sessionUserId = ack.user.id;
          if (ack.user.id !== currentUser.id) {
            // UUID changed — update context (the effect will NOT re-run because
            // chatOpenHandled will block double-processing and hasJoinedSession
            // is true, preventing another rejoin loop).
            setCurrentUser(ack.user);
          }
          markJoinedSession();
          openChat();
        },
      );
    };

    // ── Initial connection: rejoin if needed, then open chat ─────────────
    // `firstConnectHandled` prevents the persistent `connect` listener from
    // also firing on the very first connection when proceed() is the handler.
    let firstConnectHandled = false;

    const proceed = () => {
      firstConnectHandled = true;
      if (hasJoinedSession()) {
        openChat();
      } else {
        rejoinThenOpen();
      }
    };

    // ── Auto-reconnect: re-join + re-open after network drop ─────────────
    const onConnect = () => {
      if (!firstConnectHandled) {
        // The very first connection in this effect run — handled by proceed()
        proceed();
        return;
      }
      // Subsequent reconnect (network recovered, server restart, etc.)
      clearJoinedSession();
      rejoinThenOpen();
    };

    socket.on("connect", onConnect);

    if (socket.connected) {
      // Socket already open — fire proceed() directly and mark first connect done
      proceed();
    }
    // If not connected, `onConnect` will call proceed() on first fire.

    // ── message:receive ──────────────────────────────────────────────────
    const onMessage = ({ message, roomId }: MessageReceivePayload) => {
      if (roomId !== roomIdRef.current) return;

      const tagged = tagOwn(message, currentUser.id);

      setMessages(prev => {
        if (prev.some(m => m.id === message.id)) return prev; // dedup
        return [...prev, tagged];
      });

      // Persist immediately
      if (stableKeyRef.current) {
        appendMessage(stableKeyRef.current, tagged);
      }

      socket.emit("message:read", { roomId });
      if (isNearBottom()) setTimeout(() => scrollToBottom(), 60);
    };
    socket.on("message:receive", onMessage);

    // ── message:read_ack (mark our sent messages as read) ────────────────
    const onReadAck = ({ roomId }: ReadAckPayload) => {
      if (roomId !== roomIdRef.current) return;
      setMessages(prev => prev.map(m => ({ ...m, read: true })));
    };
    socket.on("message:read_ack", onReadAck);

    // ── typing:indicator ─────────────────────────────────────────────────
    const onTyping = ({ userId, isTyping }: TypingIndicatorPayload) => {
      if (userId !== targetUserId) return;
      setIsOtherTyping(isTyping);
      if (isTyping && isNearBottom()) scrollToBottom();
    };
    socket.on("typing:indicator", onTyping);

    // ── user:status ──────────────────────────────────────────────────────
    const onStatus = ({ userId, isOnline }: UserStatusPayload) => {
      if (userId !== targetUserId) return;
      setOtherOnline(isOnline);
      if (!isOnline) {
        // Other user disconnected — disable input and show "has left" divider
        setChatStatus(prev => prev === "ready" ? "user_left" : prev);
      } else {
        // Other user came back online (e.g. reloaded the page) — re-enable chat.
        // The room is still open on the server (socket never left), so messages
        // will flow immediately without any extra handshake needed.
        setChatStatus(prev => prev === "user_left" ? "ready" : prev);
      }
    };
    socket.on("user:status", onStatus);

    return () => {
      chatOpenHandled = true; // prevent any in-flight callbacks from processing
      setActiveChat(null);
      socket.off("connect",         onConnect);
      socket.off("chat:opened",     handleOpened);
      socket.off("message:receive", onMessage);
      socket.off("message:read_ack", onReadAck);
      socket.off("typing:indicator", onTyping);
      socket.off("user:status",     onStatus);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUserId, currentUser]);

  // ── Typing emissions ──────────────────────────────────────────────────────
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    const roomId = roomIdRef.current;
    if (!roomId) return;
    const socket = connectSocket();
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit("typing:start", { roomId });
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.emit("typing:stop", { roomId });
    }, 2200);
  };

  // ── Image picker ──────────────────────────────────────────────────────────
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const err = validateImageFile(file);
    if (err) { setImageError(err); return; }
    setImageError("");
    setCompressing(true);
    try {
      const dataUrl = await compressImage(file);
      setPendingImage(dataUrl);
      setImageFileName(file.name);
      setImageSize(base64SizeLabel(dataUrl));
    } catch (ex) {
      setImageError(ex instanceof Error ? ex.message : "Failed to process image.");
    } finally {
      setCompressing(false);
    }
  };

  const cancelImage = () => {
    setPendingImage(null);
    setImageFileName("");
    setImageSize("");
    setImageError("");
    inputRef.current?.focus();
  };

  // ── Send ──────────────────────────────────────────────────────────────────
  const sendMessage = useCallback(() => {
    const text   = input.trim();
    const roomId = roomIdRef.current;
    if ((!text && !pendingImage) || !roomId || chatStatus !== "ready") return;

    const socket = connectSocket();

    if (isTypingRef.current) {
      isTypingRef.current = false;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      socket.emit("typing:stop", { roomId });
    }

    if (pendingImage) {
      socket.emit("message:send", {
        roomId, text: text || "", imageData: pendingImage, messageType: "image",
      });
      cancelImage();
    } else {
      socket.emit("message:send", { roomId, text, messageType: "text" });
    }

    setInput("");
    scrollToBottom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, pendingImage, chatStatus, scrollToBottom]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const gradient = otherUser ? avatarGradient(otherUser.name) : "";
  const initial  = otherUser?.name.charAt(0).toUpperCase() ?? "?";
  const gender   = otherUser ? genderMeta(otherUser.gender) : null;
  const canSend  = chatStatus === "ready" && (!!input.trim() || !!pendingImage);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen flex-col bg-background">
      <div className="mx-auto flex h-full w-full max-w-2xl flex-col sm:h-screen sm:border-x sm:border-border">

        {/* ═══ HEADER ══════════════════════════════════════════════════════ */}
        <header className="flex items-center gap-3 border-b border-border bg-background/80 px-4 py-3 backdrop-blur-xl shrink-0">
          <Button variant="ghost" size="icon" onClick={() => router.back()} className="shrink-0 -ml-1">
            <ArrowLeft className="h-5 w-5" />
          </Button>

          {chatStatus === "loading" && !otherUser ? (
            <div className="flex flex-1 items-center gap-3">
              <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
              <div className="flex flex-col gap-1.5">
                <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
                <div className="h-2.5 w-14 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ) : otherUser ? (
            <div className="flex flex-1 items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <div className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-white text-sm font-bold shadow-md", gradient)}>
                  {initial}
                </div>
                <span className={cn(
                  "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-background transition-colors duration-300",
                  otherOnline ? "bg-emerald-500" : "bg-zinc-400",
                )} />
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground truncate">{otherUser.name}</span>
                  <span className="text-xs text-muted-foreground shrink-0">{otherUser.age} yrs</span>
                  {gender && <Badge className={cn("shrink-0 text-[10px] py-0 px-1.5", gender.className)}>{gender.label}</Badge>}
                </div>
                <span className={cn("text-xs font-medium transition-colors duration-300", otherOnline ? "text-emerald-500" : "text-muted-foreground")}>
                  {isOtherTyping ? <span className="animate-pulse">typing…</span>
                    : chatStatus === "offline_cache" ? "Offline — showing history"
                    : otherOnline ? "Online" : "Offline"}
                </span>
              </div>
            </div>
          ) : null}
        </header>

        {/* ═══ MESSAGES ════════════════════════════════════════════════════ */}
        <div ref={containerRef} className="flex-1 overflow-y-auto custom-scroll px-4 py-6 min-h-0">

          {/* Loading (and no cached messages to show yet) */}
          {chatStatus === "loading" && messages.length === 0 && (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-sm">Opening chat…</span>
              </div>
            </div>
          )}

          {/* Hard error — no cache */}
          {chatStatus === "error" && (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-4 text-center max-w-xs">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/10">
                  <UserX className="h-7 w-7 text-rose-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Couldn&apos;t open chat</p>
                  <p className="mt-1 text-xs text-muted-foreground">{errorMsg}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => router.back()}>Go back</Button>
              </div>
            </div>
          )}

          {/* Messages (shown for ready / user_left / offline_cache + any pre-loaded state) */}
          {(messages.length > 0 || chatStatus === "ready" || chatStatus === "user_left" || chatStatus === "offline_cache") && (
            <div className="flex flex-col gap-2.5">

              {/* Offline-cache banner */}
              {chatStatus === "offline_cache" && (
                <div className="flex items-center justify-center gap-2 py-2 mb-2 animate-fade-in">
                  <div className="h-px flex-1 bg-border" />
                  <span className="flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-[11px] text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    Saved history — user is offline
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}

              {/* Loading indicator while fetching server state (but cache is shown) */}
              {chatStatus === "loading" && messages.length > 0 && (
                <div className="flex items-center justify-center gap-2 py-1 mb-2">
                  <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                  <span className="text-[11px] text-muted-foreground">Syncing…</span>
                </div>
              )}

              {/* Empty state */}
              {messages.length === 0 && chatStatus === "ready" && (
                <div className="flex flex-col items-center gap-3 py-16 text-center animate-fade-in">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full gradient-brand shadow-lg shadow-violet-500/20">
                    <MessageCircle className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Start the conversation</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Say hi to <span className="font-medium text-foreground">{otherUser?.name}</span>!
                    </p>
                  </div>
                </div>
              )}

              {/* Bubbles */}
              {messages.map((msg, i) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isOwn={resolveIsOwn(msg, currentUser?.id ?? "")}
                  showName={i === 0 || messages[i - 1]?.senderId !== msg.senderId}
                />
              ))}

              {/* Typing indicator */}
              {isOtherTyping && (
                <div className="self-start animate-fade-in">
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-card border border-border px-4 py-3">
                    <span className="dot-bounce-1 h-2 w-2 rounded-full bg-muted-foreground" />
                    <span className="dot-bounce-2 h-2 w-2 rounded-full bg-muted-foreground" />
                    <span className="dot-bounce-3 h-2 w-2 rounded-full bg-muted-foreground" />
                  </div>
                </div>
              )}

              {/* User-left divider */}
              {chatStatus === "user_left" && (
                <div className="flex items-center justify-center gap-2 py-3 animate-fade-in">
                  <div className="h-px flex-1 bg-border" />
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground px-2">
                    <WifiOff className="h-3.5 w-3.5" />
                    {otherUser?.name} has left
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* ═══ INPUT AREA ══════════════════════════════════════════════════ */}
        <div className="shrink-0 border-t border-border bg-background/80 backdrop-blur-xl">

          {/* Image preview */}
          {(pendingImage || compressing) && (
            <div className="mx-4 mt-3 animate-fade-in">
              <div className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-border bg-muted/50 p-2.5">
                <div className="absolute left-0 top-0 h-full w-0.5 gradient-brand rounded-l-xl" />
                {compressing ? (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <img src={pendingImage!} alt="Preview" className="h-12 w-12 shrink-0 rounded-lg object-cover shadow-sm" />
                )}
                <div className="flex flex-1 flex-col gap-0.5 min-w-0">
                  <span className="text-xs font-medium text-foreground truncate">
                    {compressing ? "Compressing…" : imageFileName}
                  </span>
                  {!compressing && <span className="text-[10px] text-muted-foreground">{imageSize} · ready</span>}
                </div>
                {!compressing && (
                  <button onClick={cancelImage} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Image error */}
          {imageError && (
            <div className="mx-4 mt-2 flex items-center gap-2 text-xs text-rose-400 animate-fade-in">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1">{imageError}</span>
              <button onClick={() => setImageError("")} className="text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
            </div>
          )}

          {/* Input row */}
          <div className="flex items-center gap-2 px-4 py-3">
            <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileChange} disabled={chatStatus !== "ready"} />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={chatStatus !== "ready" || compressing}
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border",
                "text-muted-foreground transition-all duration-150",
                "hover:border-ring/50 hover:bg-muted hover:text-foreground",
                "disabled:pointer-events-none disabled:opacity-40",
                pendingImage && "border-violet-500/50 bg-violet-500/10 text-violet-400",
              )}
              aria-label="Attach image"
            >
              <ImagePlus className="h-4 w-4" />
            </button>

            <Input
              ref={inputRef}
              placeholder={
                chatStatus === "offline_cache" ? "User is offline — read only"
                : chatStatus === "user_left"   ? "Chat ended — read only"
                : pendingImage                 ? "Add a caption… (optional)"
                :                               `Message ${otherUser?.name ?? ""}…`
              }
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              disabled={chatStatus !== "ready"}
              className="flex-1"
              autoComplete="off"
              maxLength={2000}
            />

            <Button onClick={sendMessage} disabled={!canSend} size="icon" className="shrink-0" aria-label="Send">
              <Send className="h-4 w-4" />
            </Button>
          </div>

          <p className="pb-2 text-center text-[10px] text-muted-foreground">
            Enter to send · history saved locally
          </p>
        </div>

      </div>
    </div>
  );
}
