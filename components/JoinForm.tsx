"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getDeviceId } from "@/lib/deviceStore";
import { connectSocket, markJoinedSession } from "@/lib/socket";
import { useCurrentUser, type UserInfo } from "@/lib/userContext";
import { ArrowRight, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface FormState {
  name: string;
  age: string;
  gender: string;
}

export function JoinForm() {
  const router = useRouter();
  const { setCurrentUser } = useCurrentUser();

  const [form, setForm] = useState<FormState>({ name: "", age: "", gender: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const update = (key: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Client-side validation
    if (!form.name.trim()) return setError("Please enter a nickname.");
    if (!form.age || isNaN(Number(form.age))) return setError("Please enter a valid age.");
    if (Number(form.age) < 13) return setError("You must be at least 13 years old.");
    if (Number(form.age) > 120) return setError("Please enter a valid age.");
    if (!form.gender) return setError("Please select a gender.");

    setLoading(true);
    const socket = connectSocket();

    const joinPayload = {
      name: form.name.trim(),
      age: Number(form.age),
      gender: form.gender,
      deviceId: getDeviceId(),
    };

    let settled = false;

    const settle = (user: UserInfo) => {
      if (settled) return;
      settled = true;
      markJoinedSession();
      setCurrentUser(user);
      setLoading(false);
      router.push("/users");
    };

    const onError = (err: { message: string; }) => {
      if (settled) return;
      settled = true;
      setError(err.message ?? "Something went wrong.");
      setLoading(false);
    };

    // Try callback-style ack first
    socket.emit("user:join", joinPayload, (ack: { user: UserInfo; }) => {
      settle(ack.user);
    });

    // Fallback: event-based response (if server doesn't call ack)
    socket.once("user:joined", (ack: { user: UserInfo; }) => settle(ack.user));
    socket.once("error", onError);

    // Timeout guard
    setTimeout(() => {
      if (!settled) {
        settled = true;
        setError("Could not reach the server. Is the backend running?");
        setLoading(false);
      }
    }, 6000);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {/* Nickname */}
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          placeholder="e.g. James Bond"
          value={form.name}
          onChange={(e) => update("name")(e.target.value)}
          maxLength={32}
          disabled={loading}
          autoFocus
          autoComplete="off"
        />
      </div>

      {/* Age */}
      <div className="flex flex-col gap-2">
        <Label htmlFor="age">Age</Label>
        <Input
          id="age"
          type="number"
          placeholder="18"
          min={13}
          max={120}
          value={form.age}
          onChange={(e) => update("age")(e.target.value)}
          disabled={loading}
        />
      </div>

      {/* Gender */}
      <div className="flex flex-col gap-2">
        <Label>Gender</Label>
        <Select
          value={form.gender}
          onValueChange={update("gender")}
          disabled={loading}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select your gender" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="male">Male</SelectItem>
            <SelectItem value="female">Female</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Error message */}
      {error && (
        <p className="text-sm text-rose-400 animate-fade-in">{error}</p>
      )}

      {/* Submit */}
      <Button
        type="submit"
        size="lg"
        disabled={loading}
        className="mt-1 w-full text-base font-semibold tracking-wide"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Connecting…
          </>
        ) : (
          <>
            Start Chatting
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </Button>
    </form>
  );
}
