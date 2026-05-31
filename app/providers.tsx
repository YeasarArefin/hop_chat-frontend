"use client";

import { ThemeProvider } from "next-themes";
import { UserProvider } from "@/lib/userContext";
import { UnreadProvider } from "@/lib/unreadContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange={false}
    >
      <UserProvider>
        {/* UnreadProvider must be inside UserProvider so it can read currentUser */}
        <UnreadProvider>{children}</UnreadProvider>
      </UserProvider>
    </ThemeProvider>
  );
}
