"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type TeamPlayer = {
  id: string;
  name: string;
  jerseyNumber: number;
};

type TeamOption = {
  id: string;
  name: string;
  players: TeamPlayer[];
};

type PlayerSelectionState = {
  isPlaying: boolean;
  isStarter: boolean;
};

type DraftPlayer = {
  id: string;
  name: string;
  jerseyNumber: string;
  isPlaying: boolean;
  isStarter: boolean;
};

function createDraftPlayer(index: number): DraftPlayer {
  return {
    id: `draft-${Date.now()}-${index}`,
    name: "",
    jerseyNumber: "",
    isPlaying: true,
    isStarter: false,
  };
}

function initializeSelection(players: TeamPlayer[]) {
  const selection: Record<string, PlayerSelectionState> = {};
  players.forEach((player, index) => {
    selection[player.id] = {
      isPlaying: true,
      isStarter: index < 5,
    };
  });
  return selection;
}

export function NewGameForm({ teams }: { teams: TeamOption[] }) {
  const router = useRouter();
  const [selectedTeamId, setSelectedTeamId] = useState(teams[0]?.id ?? "");
  const [opponentTeamName, setOpponentTeamName] = useState("");
  const [selection, setSelection] = useState<Record<string, PlayerSelectionState>>(() =>
    teams[0] ? initializeSelection(teams[0].players) : {},
  );
  const [newPlayers, setNewPlayers] = useState<DraftPlayer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedTeam = useMemo(
    () => teams.find((team) => team.id === selectedTeamId) ?? null,
    [teams, selectedTeamId],
  );

  useEffect(() => {
    if (selectedTeam) {
      setSelection(initializeSelection(selectedTeam.players));
    }
    setNewPlayers([]);
  }, [selectedTeamId, selectedTeam]);

  if (!selectedTeam) {
    return (
      <div className="card stack-tight">
        <p>Create a team first before starting a game.</p>
      </div>
    );
  }

  const startersCount =
    selectedTeam.players.filter((player) => selection[player.id]?.isStarter).length +
    newPlayers.filter((player) => player.isStarter && player.isPlaying).length;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!selectedTeam) {
      setError("Select a team first.");
      return;
    }

    const existingDnpIds = selectedTeam.players
      .filter((player) => !selection[player.id]?.isPlaying)
      .map((player) => player.id);
    const existingStarterIds = selectedTeam.players
      .filter((player) => selection[player.id]?.isStarter)
      .map((player) => player.id);

    const cleanedNewPlayers = newPlayers
      .filter((player) => player.name.trim().length > 0 && player.jerseyNumber.trim().length > 0)
      .map((player) => ({
        name: player.name.trim(),
        jerseyNumber: Number(player.jerseyNumber),
        isPlaying: player.isPlaying,
        isStarter: player.isStarter && player.isPlaying,
      }));

    if (startersCount !== 5) {
      setError("You must have exactly 5 starters.");
      return;
    }

    const existingJerseys = new Set(selectedTeam.players.map((player) => player.jerseyNumber));
    const newJerseys = new Set<number>();
    for (const player of cleanedNewPlayers) {
      if (!Number.isInteger(player.jerseyNumber)) {
        setError("All new players need numeric jersey numbers.");
        return;
      }

      if (existingJerseys.has(player.jerseyNumber) || newJerseys.has(player.jerseyNumber)) {
        setError(`Duplicate jersey number found: ${player.jerseyNumber}`);
        return;
      }

      newJerseys.add(player.jerseyNumber);
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          trackedTeamId: selectedTeamId,
          opponentTeamName: opponentTeamName.trim(),
          newPlayers: cleanedNewPlayers,
          dnpPlayerIds: existingDnpIds,
          starterPlayerIds: existingStarterIds,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not create game");
        return;
      }

      router.push(`/games/${data.game.id}/live`);
      router.refresh();
    } catch {
      setError("Could not create game.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <label className="stack-tight">
        <span>Tracked Team</span>
        <select
          className="input"
          value={selectedTeamId}
          onChange={(event) => setSelectedTeamId(event.target.value)}
        >
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </label>

      <label className="stack-tight">
        <span>Opponent Team Name</span>
        <input
          className="input"
          value={opponentTeamName}
          onChange={(event) => setOpponentTeamName(event.target.value)}
          placeholder="Opponent team"
          required
        />
      </label>

      <div className="card stack-tight">
        <h3>Current Team Players</h3>
        <div className="stack-tight">
          {selectedTeam.players.map((player) => {
            const state = selection[player.id] ?? { isPlaying: true, isStarter: false };

            return (
              <div className="split-row" key={player.id}>
                <span>
                  #{player.jerseyNumber} {player.name}
                </span>
                <div className="inline-actions">
                  <label>
                    <input
                      type="checkbox"
                      checked={state.isPlaying}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSelection((current) => ({
                          ...current,
                          [player.id]: {
                            isPlaying: checked,
                            isStarter: checked ? current[player.id]?.isStarter ?? false : false,
                          },
                        }));
                      }}
                    />
                    Playing
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={state.isStarter}
                      disabled={!state.isPlaying}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSelection((current) => ({
                          ...current,
                          [player.id]: {
                            ...current[player.id],
                            isStarter: checked,
                          },
                        }));
                      }}
                    />
                    Starter
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card stack-tight">
        <div className="split-row">
          <h3>Add Missing Players</h3>
          <button
            className="btn"
            type="button"
            onClick={() => setNewPlayers((current) => [...current, createDraftPlayer(current.length)])}
          >
            Add Player
          </button>
        </div>

        {newPlayers.length === 0 ? <p className="muted">No additional players.</p> : null}

        <div className="stack-tight">
          {newPlayers.map((player) => (
            <div className="card" key={player.id}>
              <div className="grid-2">
                <input
                  className="input"
                  value={player.name}
                  onChange={(event) => {
                    const value = event.target.value;
                    setNewPlayers((current) =>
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
                  placeholder="Player name"
                />
                <input
                  className="input"
                  value={player.jerseyNumber}
                  onChange={(event) => {
                    const value = event.target.value;
                    setNewPlayers((current) =>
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
              </div>
              <div className="inline-actions">
                <label>
                  <input
                    type="checkbox"
                    checked={player.isPlaying}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setNewPlayers((current) =>
                        current.map((entry) =>
                          entry.id === player.id
                            ? {
                                ...entry,
                                isPlaying: checked,
                                isStarter: checked ? entry.isStarter : false,
                              }
                            : entry,
                        ),
                      );
                    }}
                  />
                  Playing
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={player.isStarter}
                    disabled={!player.isPlaying}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setNewPlayers((current) =>
                        current.map((entry) =>
                          entry.id === player.id
                            ? {
                                ...entry,
                                isStarter: checked,
                              }
                            : entry,
                        ),
                      );
                    }}
                  />
                  Starter
                </label>
                <button
                  className="btn"
                  type="button"
                  onClick={() =>
                    setNewPlayers((current) => current.filter((entry) => entry.id !== player.id))
                  }
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="muted">Starters selected: {startersCount}/5</p>
      {error ? <p className="error-text">{error}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Starting game..." : "Start Game"}
      </button>
    </form>
  );
}
