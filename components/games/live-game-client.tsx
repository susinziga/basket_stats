"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SHOT_EVENT_OPTIONS } from "@/lib/constants";

type Snapshot = {
  game: {
    id: string;
    shareCode: string;
    status: "LIVE" | "FINAL" | "SETUP";
    currentPeriod: number;
    periodSecondsRemaining: number;
    clockRunning: boolean;
    version: number;
    opponentTeamName: string;
    trackedTeam: { id: string; name: string };
    role: "OWNER" | "COLLABORATOR";
  };
  roster: Array<{
    id: string;
    snapshotName: string;
    snapshotJerseyNumber: number;
    isPlaying: boolean;
    isOnFloor: boolean;
  }>;
  events: Array<{
    id: string;
    side: "TRACKED" | "OPPONENT";
    eventType: string;
    period: number;
    clockSecondsRemaining: number;
    trackedBy: {
      id: string;
      username: string;
      name: string;
    };
    primaryRosterPlayer: {
      id: string;
      snapshotName: string;
      snapshotJerseyNumber: number;
    } | null;
    secondaryRosterPlayer: {
      id: string;
      snapshotName: string;
      snapshotJerseyNumber: number;
    } | null;
    deletedAt: string | null;
  }>;
  stats: {
    teamTotals: {
      points: number;
      fg2m: number;
      fg2a: number;
      fg3m: number;
      fg3a: number;
      ftm: number;
      fta: number;
      reboundsOff: number;
      reboundsDef: number;
      assists: number;
      steals: number;
      blocks: number;
      turnovers: number;
      fouls: number;
    };
    opponentTotals: {
      points: number;
      fg2m: number;
      fg2a: number;
      fg3m: number;
      fg3a: number;
      ftm: number;
      fta: number;
      reboundsOff: number;
      reboundsDef: number;
      assists: number;
      steals: number;
      blocks: number;
      turnovers: number;
      fouls: number;
    };
    playerStats: Array<{
      gameRosterPlayerId: string;
      name: string;
      jerseyNumber: number;
      isOnFloor: boolean;
      isPlaying: boolean;
      points: number;
      fg2m: number;
      fg2a: number;
      fg3m: number;
      fg3a: number;
      ftm: number;
      fta: number;
      reboundsOff: number;
      reboundsDef: number;
      assists: number;
      steals: number;
      blocks: number;
      turnovers: number;
      fouls: number;
    }>;
  };
  permissions: {
    canControlClock: boolean;
    canDeleteAnyEvent: boolean;
    canDeleteOwnEvent: boolean;
    canLogEvents: boolean;
    canFinalize: boolean;
    canTogglePlaying: boolean;
  };
};

function formatClock(secondsLeft: number) {
  const minutes = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (secondsLeft % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function eventLabel(eventType: string) {
  return eventType
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function LiveGameClient({ gameId }: { gameId: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [eventSide, setEventSide] = useState<"TRACKED" | "OPPONENT">("TRACKED");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>("");
  const [subOutId, setSubOutId] = useState<string>("");
  const [subInId, setSubInId] = useState<string>("");

  const onFloor = useMemo(
    () => snapshot?.roster.filter((player) => player.isOnFloor && player.isPlaying) ?? [],
    [snapshot],
  );

  const bench = useMemo(
    () => snapshot?.roster.filter((player) => !player.isOnFloor && player.isPlaying) ?? [],
    [snapshot],
  );

  const fetchSnapshot = useCallback(async () => {
    try {
      const response = await fetch(`/api/games/${gameId}/snapshot`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Failed to load game snapshot");
        return;
      }
      setSnapshot(data);
      setError(null);
    } catch {
      setError("Failed to load game snapshot");
    }
  }, [gameId]);

  useEffect(() => {
    fetchSnapshot();
    const intervalId = window.setInterval(fetchSnapshot, 1000);
    return () => window.clearInterval(intervalId);
  }, [fetchSnapshot]);

  async function postAction(path: string, body?: Record<string, unknown>) {
    setIsBusy(true);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Action failed");
        return;
      }
      await fetchSnapshot();
      setError(null);
    } catch {
      setError("Action failed");
    } finally {
      setIsBusy(false);
    }
  }

  async function patchAction(path: string, body: Record<string, unknown>) {
    setIsBusy(true);
    try {
      const response = await fetch(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Action failed");
        return;
      }
      await fetchSnapshot();
      setError(null);
    } catch {
      setError("Action failed");
    } finally {
      setIsBusy(false);
    }
  }

  async function deleteEvent(eventId: string) {
    setIsBusy(true);
    try {
      const response = await fetch(`/api/games/${gameId}/events/${eventId}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Delete failed");
        return;
      }
      await fetchSnapshot();
      setError(null);
    } catch {
      setError("Delete failed");
    } finally {
      setIsBusy(false);
    }
  }

  async function logEvent(eventType: string) {
    if (!snapshot?.permissions.canLogEvents) {
      return;
    }

    if (eventSide === "TRACKED" && !selectedPlayerId && eventType !== "SUBSTITUTION") {
      setError("Select an on-floor player first.");
      return;
    }

    await postAction(`/api/games/${gameId}/events`, {
      side: eventSide,
      eventType,
      primaryRosterPlayerId: eventSide === "TRACKED" ? selectedPlayerId || null : null,
    });
  }

  if (!snapshot) {
    return <p>Loading game...</p>;
  }

  return (
    <div className="stack">
      <div className="card stack-tight">
        <div className="split-row">
          <div>
            <h2>
              {snapshot.game.trackedTeam.name} vs {snapshot.game.opponentTeamName}
            </h2>
            <p className="muted">Share code: {snapshot.game.shareCode}</p>
          </div>
          <span className="pill">{snapshot.game.role}</span>
        </div>

        <div className="score-banner">
          <div>
            <p className="muted">Period {snapshot.game.currentPeriod}</p>
            <h1>{formatClock(snapshot.game.periodSecondsRemaining)}</h1>
          </div>
          <div className="inline-actions">
            {snapshot.permissions.canControlClock ? (
              <>
                {snapshot.game.clockRunning ? (
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={isBusy}
                    onClick={() => postAction(`/api/games/${gameId}/clock/stop`)}
                  >
                    Stop Clock
                  </button>
                ) : (
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={isBusy}
                    onClick={() => postAction(`/api/games/${gameId}/clock/start`)}
                  >
                    Start Clock
                  </button>
                )}
                <button
                  className="btn"
                  type="button"
                  disabled={isBusy}
                  onClick={() => postAction(`/api/games/${gameId}/period/next`)}
                >
                  Next Period
                </button>
              </>
            ) : null}
            {snapshot.permissions.canFinalize ? (
              snapshot.game.status === "LIVE" ? (
                <button
                  className="btn"
                  type="button"
                  disabled={isBusy}
                  onClick={() => postAction(`/api/games/${gameId}/finalize`)}
                >
                  Finalize Game
                </button>
              ) : (
                <button
                  className="btn"
                  type="button"
                  disabled={isBusy}
                  onClick={() => postAction(`/api/games/${gameId}/unfinalize`)}
                >
                  Unfinalize
                </button>
              )
            ) : null}
          </div>
        </div>
      </div>

      {error ? <p className="error-text">{error}</p> : null}

      <div className="grid-main">
        <div className="stack">
          <div className="card stack-tight">
            <h3>Lineup</h3>
            <div className="grid-2">
              <div>
                <h4>On Floor</h4>
                <ul className="list">
                  {onFloor.map((player) => (
                    <li key={player.id}>
                      #{player.snapshotJerseyNumber} {player.snapshotName}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4>Bench</h4>
                <ul className="list">
                  {bench.map((player) => (
                    <li key={player.id}>
                      #{player.snapshotJerseyNumber} {player.snapshotName}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="split-row">
              <select
                className="input"
                value={subOutId}
                onChange={(event) => setSubOutId(event.target.value)}
              >
                <option value="">Sub out...</option>
                {onFloor.map((player) => (
                  <option key={player.id} value={player.id}>
                    #{player.snapshotJerseyNumber} {player.snapshotName}
                  </option>
                ))}
              </select>
              <select
                className="input"
                value={subInId}
                onChange={(event) => setSubInId(event.target.value)}
              >
                <option value="">Sub in...</option>
                {bench.map((player) => (
                  <option key={player.id} value={player.id}>
                    #{player.snapshotJerseyNumber} {player.snapshotName}
                  </option>
                ))}
              </select>
              <button
                className="btn"
                type="button"
                disabled={isBusy || !subOutId || !subInId || snapshot.game.status !== "LIVE"}
                onClick={async () => {
                  await postAction(`/api/games/${gameId}/lineup/substitution`, {
                    outRosterPlayerId: subOutId,
                    inRosterPlayerId: subInId,
                  });
                  setSubOutId("");
                  setSubInId("");
                }}
              >
                Confirm Sub
              </button>
            </div>
          </div>

          <div className="card stack-tight">
            <div className="split-row">
              <h3>Event Pad</h3>
              <div className="inline-actions">
                <button
                  className={`btn ${eventSide === "TRACKED" ? "btn-primary" : ""}`}
                  type="button"
                  onClick={() => setEventSide("TRACKED")}
                >
                  Tracked Team
                </button>
                <button
                  className={`btn ${eventSide === "OPPONENT" ? "btn-primary" : ""}`}
                  type="button"
                  onClick={() => setEventSide("OPPONENT")}
                >
                  Opponent Team
                </button>
              </div>
            </div>

            {eventSide === "TRACKED" ? (
              <select
                className="input"
                value={selectedPlayerId}
                onChange={(event) => setSelectedPlayerId(event.target.value)}
              >
                <option value="">Select on-floor player</option>
                {onFloor.map((player) => (
                  <option key={player.id} value={player.id}>
                    #{player.snapshotJerseyNumber} {player.snapshotName}
                  </option>
                ))}
              </select>
            ) : null}

            <div className="event-grid">
              {SHOT_EVENT_OPTIONS.filter((option) => option.value !== "SUBSTITUTION").map((option) => (
                <button
                  key={option.value}
                  className="btn"
                  type="button"
                  disabled={isBusy || snapshot.game.status !== "LIVE"}
                  onClick={() => logEvent(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card stack-tight">
            <h3>Playing Availability</h3>
            <div className="stack-tight">
              {snapshot.roster.map((player) => (
                <div className="split-row" key={player.id}>
                  <span>
                    #{player.snapshotJerseyNumber} {player.snapshotName}
                  </span>
                  <div className="inline-actions">
                    <span className="muted">{player.isPlaying ? "Playing" : "DNP"}</span>
                    {snapshot.permissions.canTogglePlaying ? (
                      <button
                        className="btn"
                        type="button"
                        disabled={isBusy || player.isOnFloor}
                        onClick={() =>
                          patchAction(`/api/games/${gameId}/roster/${player.id}/playing`, {
                            isPlaying: !player.isPlaying,
                          })
                        }
                      >
                        Toggle
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card stack-tight">
            <h3>Scoreboard</h3>
            <div className="score-row">
              <div>
                <p className="muted">{snapshot.game.trackedTeam.name}</p>
                <h2>{snapshot.stats.teamTotals.points}</h2>
              </div>
              <div>
                <p className="muted">{snapshot.game.opponentTeamName}</p>
                <h2>{snapshot.stats.opponentTotals.points}</h2>
              </div>
            </div>
          </div>

          <div className="card stack-tight">
            <h3>Team Stats</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Tracked</th>
                  <th>Opponent</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>2PT</td>
                  <td>
                    {snapshot.stats.teamTotals.fg2m}/{snapshot.stats.teamTotals.fg2a}
                  </td>
                  <td>
                    {snapshot.stats.opponentTotals.fg2m}/{snapshot.stats.opponentTotals.fg2a}
                  </td>
                </tr>
                <tr>
                  <td>3PT</td>
                  <td>
                    {snapshot.stats.teamTotals.fg3m}/{snapshot.stats.teamTotals.fg3a}
                  </td>
                  <td>
                    {snapshot.stats.opponentTotals.fg3m}/{snapshot.stats.opponentTotals.fg3a}
                  </td>
                </tr>
                <tr>
                  <td>FT</td>
                  <td>
                    {snapshot.stats.teamTotals.ftm}/{snapshot.stats.teamTotals.fta}
                  </td>
                  <td>
                    {snapshot.stats.opponentTotals.ftm}/{snapshot.stats.opponentTotals.fta}
                  </td>
                </tr>
                <tr>
                  <td>REB (O/D)</td>
                  <td>
                    {snapshot.stats.teamTotals.reboundsOff}/{snapshot.stats.teamTotals.reboundsDef}
                  </td>
                  <td>
                    {snapshot.stats.opponentTotals.reboundsOff}/{snapshot.stats.opponentTotals.reboundsDef}
                  </td>
                </tr>
                <tr>
                  <td>AST</td>
                  <td>{snapshot.stats.teamTotals.assists}</td>
                  <td>{snapshot.stats.opponentTotals.assists}</td>
                </tr>
                <tr>
                  <td>STL</td>
                  <td>{snapshot.stats.teamTotals.steals}</td>
                  <td>{snapshot.stats.opponentTotals.steals}</td>
                </tr>
                <tr>
                  <td>BLK</td>
                  <td>{snapshot.stats.teamTotals.blocks}</td>
                  <td>{snapshot.stats.opponentTotals.blocks}</td>
                </tr>
                <tr>
                  <td>TOV</td>
                  <td>{snapshot.stats.teamTotals.turnovers}</td>
                  <td>{snapshot.stats.opponentTotals.turnovers}</td>
                </tr>
                <tr>
                  <td>FOUL</td>
                  <td>{snapshot.stats.teamTotals.fouls}</td>
                  <td>{snapshot.stats.opponentTotals.fouls}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card stack-tight">
            <h3>Player Box Score</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>PTS</th>
                  <th>2PT</th>
                  <th>3PT</th>
                  <th>FT</th>
                  <th>REB</th>
                  <th>AST</th>
                  <th>STL</th>
                  <th>BLK</th>
                  <th>TOV</th>
                  <th>FOUL</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.stats.playerStats.map((player) => (
                  <tr key={player.gameRosterPlayerId}>
                    <td>
                      #{player.jerseyNumber} {player.name}
                    </td>
                    <td>{player.points}</td>
                    <td>
                      {player.fg2m}/{player.fg2a}
                    </td>
                    <td>
                      {player.fg3m}/{player.fg3a}
                    </td>
                    <td>
                      {player.ftm}/{player.fta}
                    </td>
                    <td>{player.reboundsOff + player.reboundsDef}</td>
                    <td>{player.assists}</td>
                    <td>{player.steals}</td>
                    <td>{player.blocks}</td>
                    <td>{player.turnovers}</td>
                    <td>{player.fouls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card stack-tight">
            <h3>Event Timeline</h3>
            <div className="stack-tight">
              {snapshot.events.map((event) => (
                <div key={event.id} className={`timeline-item ${event.deletedAt ? "timeline-item-deleted" : ""}`}>
                  <div className="split-row">
                    <p>
                      Q{event.period} {formatClock(event.clockSecondsRemaining)} - {event.side} - {eventLabel(event.eventType)}
                    </p>
                    {!event.deletedAt ? (
                      <button
                        className="btn"
                        type="button"
                        disabled={isBusy || snapshot.game.status !== "LIVE"}
                        onClick={() => deleteEvent(event.id)}
                      >
                        Delete
                      </button>
                    ) : (
                      <span className="muted">Deleted</span>
                    )}
                  </div>
                  <p className="muted">
                    Tracker: {event.trackedBy.username} {event.primaryRosterPlayer ? `| #${event.primaryRosterPlayer.snapshotJerseyNumber} ${event.primaryRosterPlayer.snapshotName}` : ""}
                    {event.secondaryRosterPlayer
                      ? ` -> #${event.secondaryRosterPlayer.snapshotJerseyNumber} ${event.secondaryRosterPlayer.snapshotName}`
                      : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
