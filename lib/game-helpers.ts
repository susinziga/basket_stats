import { Prisma, PrismaClient } from "@prisma/client";
import { MAX_PERIOD, PERIOD_SECONDS, TRACKED_PLAYER_EVENT_TYPES } from "@/lib/constants";

export type GameRole = "OWNER" | "COLLABORATOR";

export type BoxTotals = {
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

export type PlayerBoxScore = BoxTotals & {
  gameRosterPlayerId: string;
  name: string;
  jerseyNumber: number;
  isOnFloor: boolean;
  isPlaying: boolean;
};

export function makeEmptyTotals(): BoxTotals {
  return {
    points: 0,
    fg2m: 0,
    fg2a: 0,
    fg3m: 0,
    fg3a: 0,
    ftm: 0,
    fta: 0,
    reboundsOff: 0,
    reboundsDef: 0,
    assists: 0,
    steals: 0,
    blocks: 0,
    turnovers: 0,
    fouls: 0,
  };
}

function applyEvent(totals: BoxTotals, eventType: string) {
  switch (eventType) {
    case "SHOT_2_MADE":
      totals.fg2m += 1;
      totals.fg2a += 1;
      totals.points += 2;
      break;
    case "SHOT_2_MISS":
      totals.fg2a += 1;
      break;
    case "SHOT_3_MADE":
      totals.fg3m += 1;
      totals.fg3a += 1;
      totals.points += 3;
      break;
    case "SHOT_3_MISS":
      totals.fg3a += 1;
      break;
    case "FT_MADE":
      totals.ftm += 1;
      totals.fta += 1;
      totals.points += 1;
      break;
    case "FT_MISS":
      totals.fta += 1;
      break;
    case "REBOUND_OFF":
      totals.reboundsOff += 1;
      break;
    case "REBOUND_DEF":
      totals.reboundsDef += 1;
      break;
    case "ASSIST":
      totals.assists += 1;
      break;
    case "STEAL":
      totals.steals += 1;
      break;
    case "BLOCK":
      totals.blocks += 1;
      break;
    case "TURNOVER":
      totals.turnovers += 1;
      break;
    case "FOUL":
      totals.fouls += 1;
      break;
    default:
      break;
  }
}

export function buildBoxScore(
  roster: Array<{
    id: string;
    snapshotName: string;
    snapshotJerseyNumber: number;
    isOnFloor: boolean;
    isPlaying: boolean;
  }>,
  events: Array<{
    side: string;
    eventType: string;
    primaryRosterPlayerId: string | null;
    deletedAt: Date | null;
  }>,
) {
  const teamTotals = makeEmptyTotals();
  const opponentTotals = makeEmptyTotals();
  const perPlayer = new Map<string, PlayerBoxScore>();

  for (const player of roster) {
    perPlayer.set(player.id, {
      ...makeEmptyTotals(),
      gameRosterPlayerId: player.id,
      name: player.snapshotName,
      jerseyNumber: player.snapshotJerseyNumber,
      isOnFloor: player.isOnFloor,
      isPlaying: player.isPlaying,
    });
  }

  for (const event of events) {
    if (event.deletedAt) {
      continue;
    }

    if (event.side === "TRACKED") {
      applyEvent(teamTotals, event.eventType);
      if (TRACKED_PLAYER_EVENT_TYPES.has(event.eventType) && event.primaryRosterPlayerId) {
        const playerTotals = perPlayer.get(event.primaryRosterPlayerId);
        if (playerTotals) {
          applyEvent(playerTotals, event.eventType);
        }
      }
    } else {
      applyEvent(opponentTotals, event.eventType);
    }
  }

  return {
    teamTotals,
    opponentTotals,
    playerStats: Array.from(perPlayer.values()).sort((a, b) => a.jerseyNumber - b.jerseyNumber),
  };
}

export function generateShareCode(length = 8) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let output = "";
  for (let i = 0; i < length; i += 1) {
    output += chars[Math.floor(Math.random() * chars.length)];
  }
  return output;
}

export function resolveClock(
  game: {
    periodSecondsRemaining: number;
    clockRunning: boolean;
    clockLastStartedAt: Date | null;
  },
  now = Date.now(),
) {
  if (!game.clockRunning || !game.clockLastStartedAt) {
    return {
      remainingSeconds: game.periodSecondsRemaining,
      expired: game.periodSecondsRemaining <= 0,
      elapsedSeconds: 0,
    };
  }

  const elapsedSeconds = Math.max(0, Math.floor((now - game.clockLastStartedAt.getTime()) / 1000));
  const remainingSeconds = Math.max(0, game.periodSecondsRemaining - elapsedSeconds);
  return {
    remainingSeconds,
    expired: remainingSeconds <= 0,
    elapsedSeconds,
  };
}

export function formatClock(remainingSeconds: number) {
  const minutes = Math.floor(remainingSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (remainingSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export async function findGameWithRole(prisma: PrismaClient, gameId: string, userId: string) {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: {
      id: true,
      ownerId: true,
      status: true,
      currentPeriod: true,
      periodSecondsRemaining: true,
      clockRunning: true,
      clockLastStartedAt: true,
      version: true,
      shareCode: true,
      collaborators: {
        where: { userId },
        select: { id: true },
      },
    },
  });

  if (!game) {
    return null;
  }

  if (game.ownerId === userId) {
    return { game, role: "OWNER" as GameRole };
  }

  if (game.collaborators.length > 0) {
    return { game, role: "COLLABORATOR" as GameRole };
  }

  return null;
}

export function isOwner(role: GameRole) {
  return role === "OWNER";
}

export async function stopClockIfExpired(
  tx: Prisma.TransactionClient,
  game: {
    id: string;
    periodSecondsRemaining: number;
    clockRunning: boolean;
    clockLastStartedAt: Date | null;
  },
) {
  const clock = resolveClock(game);
  if (!clock.expired) {
    return clock;
  }

  if (game.clockRunning) {
    await tx.game.update({
      where: { id: game.id },
      data: {
        periodSecondsRemaining: 0,
        clockRunning: false,
        clockLastStartedAt: null,
      },
    });
  }

  return {
    ...clock,
    remainingSeconds: 0,
  };
}

export function canAdvancePeriod(currentPeriod: number) {
  return currentPeriod < MAX_PERIOD;
}

export function defaultPeriodSeconds() {
  return PERIOD_SECONDS;
}
