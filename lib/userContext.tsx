"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";

export interface UserInfo {
  id: string;
  socketId: string;
  name: string;
  age: number;
  gender: string;
  joinedAt: string;
  isOnline: boolean;
}

interface UserContextValue {
  currentUser: UserInfo | null;
  setCurrentUser: (user: UserInfo | null) => void;
  /** True while we're still reading from localStorage on mount */
  hydrating: boolean;
}

/** Stored in localStorage (not sessionStorage) so the session survives reloads. */
const USER_KEY = "anonchat_user";

const UserContext = createContext<UserContextValue | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUserState] = useState<UserInfo | null>(null);
  const [hydrating, setHydrating] = useState(true);

  // Restore from localStorage after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      if (raw) setCurrentUserState(JSON.parse(raw) as UserInfo);
    } catch {
      localStorage.removeItem(USER_KEY);
    } finally {
      setHydrating(false);
    }
  }, []);

  const setCurrentUser = (user: UserInfo | null) => {
    setCurrentUserState(user);
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_KEY);
    }
  };

  return (
    <UserContext.Provider value={{ currentUser, setCurrentUser, hydrating }}>
      {children}
    </UserContext.Provider>
  );
}

export function useCurrentUser(): UserContextValue {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useCurrentUser must be used within <UserProvider>");
  return ctx;
}
