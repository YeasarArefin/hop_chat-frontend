"use client";

import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { useCurrentUser } from "@/lib/userContext";
import { ChatWindow } from "@/components/ChatWindow";

export default function ChatPage() {
  const { currentUser, hydrating } = useCurrentUser();
  const router = useRouter();
  const params = useParams();
  const targetUserId = params.userId as string;

  // Auth guard
  useEffect(() => {
    if (!hydrating && !currentUser) {
      router.replace("/");
    }
  }, [hydrating, currentUser, router]);

  // Avoid flashing the window before sessionStorage resolves
  if (hydrating || !currentUser) return null;

  return <ChatWindow targetUserId={targetUserId} />;
}
