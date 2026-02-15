"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function JoinGameForm() {
  const router = useRouter();
  const [shareCode, setShareCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/games/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareCode: shareCode.trim().toUpperCase() }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not join game");
        return;
      }

      router.push(`/games/${data.gameId}/live`);
      router.refresh();
    } catch {
      setError("Could not join game.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card stack-tight">
      <h3>Join Live Game</h3>
      <input
        className="input"
        value={shareCode}
        onChange={(event) => setShareCode(event.target.value)}
        placeholder="Share code"
        required
      />
      {error ? <p className="error-text">{error}</p> : null}
      <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Joining..." : "Join Game"}
      </button>
    </form>
  );
}
