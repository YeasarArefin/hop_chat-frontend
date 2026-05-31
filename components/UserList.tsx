"use client";

import { useEffect, useState, useMemo } from "react";
import { LayoutGrid, List, Search, Users, Wifi, WifiOff } from "lucide-react";
import { connectSocket } from "@/lib/socket";
import { useCurrentUser, type UserInfo } from "@/lib/userContext";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserCard } from "@/components/UserCard";
import { cn } from "@/lib/utils";

type GenderFilter = "all" | "male" | "female" | "other";
type AgeFilter    = "all" | "13-17" | "18-24" | "25-34" | "35+";
type ViewMode     = "grid" | "list";

const VIEW_KEY = "anonchat_view";

export function UserList() {
  const { currentUser } = useCurrentUser();
  const [users, setUsers]         = useState<UserInfo[]>([]);
  const [connected, setConnected] = useState(false);
  const [viewMode, setViewMode]   = useState<ViewMode>("grid");

  // Filter state
  const [search,       setSearch]       = useState("");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("all");
  const [ageFilter,    setAgeFilter]    = useState<AgeFilter>("all");

  // Restore view preference from localStorage after mount
  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY) as ViewMode | null;
    if (saved === "grid" || saved === "list") setViewMode(saved);
  }, []);

  const changeView = (mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem(VIEW_KEY, mode);
  };

  // ── Socket setup ──────────────────────────────────────────────────────────
  // Intentionally run once on mount (no deps).
  // • onConnect fetches the fresh list on every (re)connect — no need to
  //   re-run this effect when currentUser changes.
  // • Filtering lives in useMemo below and reacts to currentUser automatically.
  useEffect(() => {
    const socket = connectSocket();

    const fetchList = () =>
      socket.emit("user:list", (res: { users: UserInfo[] }) => setUsers(res.users));

    const onConnect = () => {
      setConnected(true);
      fetchList();           // always refresh the list on (re)connect
    };
    const onDisconnect = () => setConnected(false);
    const onUserList   = ({ users: list }: { users: UserInfo[] }) => setUsers(list);

    socket.on("connect",    onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("user:list",  onUserList);

    // If already connected when this runs (came from JoinForm in same session)
    if (socket.connected) {
      setConnected(true);
      fetchList();
    }

    return () => {
      socket.off("connect",    onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("user:list",  onUserList);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Filtered list (exclude self) ─────────────────────────────────────────
  const filtered = useMemo(() => {
    return users
      .filter((u) => u.id !== currentUser?.id)
      .filter((u) =>
        search.trim()
          ? u.name.toLowerCase().includes(search.trim().toLowerCase())
          : true
      )
      .filter((u) =>
        genderFilter !== "all"
          ? u.gender === genderFilter ||
            (genderFilter === "other" && !["male", "female"].includes(u.gender))
          : true
      )
      .filter((u) => {
        if (ageFilter === "all")   return true;
        if (ageFilter === "13-17") return u.age >= 13 && u.age <= 17;
        if (ageFilter === "18-24") return u.age >= 18 && u.age <= 24;
        if (ageFilter === "25-34") return u.age >= 25 && u.age <= 34;
        if (ageFilter === "35+")   return u.age >= 35;
        return true;
      });
  }, [users, currentUser, search, genderFilter, ageFilter]);

  const onlineCount = users.filter((u) => u.id !== currentUser?.id && u.isOnline).length;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-6">

      {/* ── Status bar + view toggle ──────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        {/* Left: connection + count */}
        <div className="flex items-center gap-2 text-xs">
          {connected ? (
            <span className="flex items-center gap-1.5 text-emerald-500">
              <Wifi className="h-3.5 w-3.5" />
              Connected
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-rose-400">
              <WifiOff className="h-3.5 w-3.5" />
              Disconnected
            </span>
          )}
          <span className="text-muted-foreground">·</span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <Users className="h-3.5 w-3.5" />
            {onlineCount} {onlineCount === 1 ? "person" : "people"} online
          </span>
        </div>

        {/* Right: grid / list toggle */}
        <div className="flex items-center rounded-lg border border-border bg-muted p-0.5 gap-0.5">
          <button
            onClick={() => changeView("grid")}
            title="Grid view"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md transition-all duration-150",
              viewMode === "grid"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => changeView("list")}
            title="List view"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md transition-all duration-150",
              viewMode === "list"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* ── Filter bar ───────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Gender filter */}
        <Select value={genderFilter} onValueChange={(v) => setGenderFilter(v as GenderFilter)}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All genders</SelectItem>
            <SelectItem value="male">Male</SelectItem>
            <SelectItem value="female">Female</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>

        {/* Age filter */}
        <Select value={ageFilter} onValueChange={(v) => setAgeFilter(v as AgeFilter)}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All ages</SelectItem>
            <SelectItem value="13-17">13 – 17</SelectItem>
            <SelectItem value="18-24">18 – 24</SelectItem>
            <SelectItem value="25-34">25 – 34</SelectItem>
            <SelectItem value="35+">35 +</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* ── User list / grid ─────────────────────────────────────────────────── */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Users className="h-6 w-6 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">
              {search || genderFilter !== "all" || ageFilter !== "all"
                ? "No users match your filters"
                : "No one else is online yet"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {search || genderFilter !== "all" || ageFilter !== "all"
                ? "Try adjusting your search or filters"
                : "Share the link and invite a friend"}
            </p>
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((user, i) => (
            <UserCard key={user.id} user={user} index={i} layout="grid" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((user, i) => (
            <UserCard key={user.id} user={user} index={i} layout="list" />
          ))}
        </div>
      )}
    </div>
  );
}
