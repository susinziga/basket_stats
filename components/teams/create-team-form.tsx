"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type DraftPlayer = {
  id: string;
  name: string;
  jerseyNumber: string;
};

function createDraftPlayer(index: number): DraftPlayer {
  return {
    id: `new-${Date.now()}-${index}`,
    name: "",
    jerseyNumber: "",
  };
}

export function CreateTeamForm() {
  const router = useRouter();
  const [teamName, setTeamName] = useState("");
  const [players, setPlayers] = useState<DraftPlayer[]>([
    createDraftPlayer(0),
    createDraftPlayer(1),
    createDraftPlayer(2),
    createDraftPlayer(3),
    createDraftPlayer(4),
  ]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasDuplicateJersey = useMemo(() => {
    const seen = new Set<number>();
    for (const player of players) {
      const raw = player.jerseyNumber.trim();
      if (raw.length === 0) {
        continue;
      }

      const jersey = Number(raw);
      if (!Number.isInteger(jersey)) {
        continue;
      }

      if (seen.has(jersey)) {
        return true;
      }

      seen.add(jersey);
    }

    return false;
  }, [players]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (hasDuplicateJersey) {
      setError("Jersey numbers must be unique.");
      return;
    }

    const cleanedPlayers = players
      .map((player) => ({
        name: player.name.trim(),
        jerseyNumber: Number(player.jerseyNumber.trim()),
      }))
      .filter((player) => player.name.length > 0 && Number.isInteger(player.jerseyNumber));

    if (cleanedPlayers.length < 5) {
      setError("Add at least 5 players before creating a team.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: teamName.trim(),
          players: cleanedPlayers,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not create team");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Could not create team.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <label className="stack-tight">
        <span>Team name</span>
        <input
          className="input"
          value={teamName}
          onChange={(event) => setTeamName(event.target.value)}
          placeholder="My Team"
          required
        />
      </label>

      <div className="card stack-tight">
        <div className="split-row">
          <h3>Players</h3>
          <button
            className="btn"
            type="button"
            onClick={() => setPlayers((current) => [...current, createDraftPlayer(current.length)])}
          >
            Add Player
          </button>
        </div>

        <div className="stack-tight">
          {players.map((player, index) => (
            <div className="grid-2" key={player.id}>
              <input
                className="input"
                value={player.name}
                onChange={(event) => {
                  const value = event.target.value;
                  setPlayers((current) =>
                    current.map((entry) =>
                      entry.id === player.id
                        ? {
                            ...entry,
                            name: value,
                          }
                        : entry,
                    ),
                  );
                }}
                placeholder={`Player ${index + 1} name`}
              />
              <div className="split-row">
                <input
                  className="input"
                  value={player.jerseyNumber}
                  onChange={(event) => {
                    const value = event.target.value;
                    setPlayers((current) =>
                      current.map((entry) =>
                        entry.id === player.id
                          ? {
                              ...entry,
                              jerseyNumber: value,
                            }
                          : entry,
                      ),
                    );
                  }}
                  inputMode="numeric"
                  placeholder="Jersey #"
                />
                <button
                  className="btn"
                  type="button"
                  onClick={() =>
                    setPlayers((current) => current.filter((entry) => entry.id !== player.id))
                  }
                  disabled={players.length <= 5}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {error ? <p className="error-text">{error}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creating..." : "Create Team"}
      </button>
    </form>
  );
}
