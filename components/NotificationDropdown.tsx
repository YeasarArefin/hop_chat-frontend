"use client";
import { Bell } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUnread } from "@/lib/unreadContext";

export default function NotificationDropdown() {
  const { totalUnreadCount, notifications, clearUnread } = useUnread();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleClick = (userId: string) => {
    clearUnread(userId);
    setOpen(false);
    router.push(`/chat/${userId}`);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="relative rounded-full p-2 hover:bg-muted/50 transition-colors"
        title="Messages"
      >
        <Bell className="h-5 w-5 text-muted-foreground" />
        {totalUnreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs font-medium text-white shadow">
            {totalUnreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-50 w-80 max-h-96 overflow-y-auto rounded-lg border bg-card shadow-lg">
          <div className="p-2">
            {notifications.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground">No new messages</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.userId}
                  onClick={() => handleClick(n.userId)}
                  className="flex w-full items-center space-x-3 rounded-md p-2 hover:bg-muted"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-xs font-medium text-white">
                    {n.name?.charAt(0).toUpperCase() ?? "?"}
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-medium text-foreground truncate">{n.name}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {n.snippet}
                    </p>
                  </div>
                  {n.count > 1 && (
                    <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs font-medium text-white">
                      {n.count}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
