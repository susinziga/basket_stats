import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { buildBoxScore, resolveClock } from "@/lib/game-helpers";

export async function GET(
  request: Request,
  context: { params: Promise<{ gameId: string }> },
) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const { gameId } = await context.params;

  const game = await prisma.game.findFirst({
    where: {
      id: gameId,
      OR: [
        { ownerId: session.user.id },
        { collaborators: { some: { userId: session.user.id } } },
      ],
    },
    include: {
      owner: {
        select: {
          id: true,
          username: true,
          name: true,
        },
      },
      collaborators: {
        include: {
          user: {
            select: {
              id: true,
              username: true,
              name: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
      trackedTeam: {
        select: {
          id: true,
          name: true,
        },
      },
      rosterPlayers: {
        include: {
          teamPlayer: {
            select: {
              id: true,
              name: true,
              jerseyNumber: true,
            },
          },
        },
        orderBy: { snapshotJerseyNumber: "asc" },
      },
      events: {
        orderBy: { createdAt: "desc" },
        take: 300,
        include: {
          trackedBy: {
            select: {
              id: true,
              username: true,
              name: true,
            },
          },
          deletedBy: {
            select: {
              id: true,
              username: true,
              name: true,
            },
          },
          primaryRosterPlayer: {
            select: {
              id: true,
              snapshotName: true,
              snapshotJerseyNumber: true,
            },
          },
          secondaryRosterPlayer: {
            select: {
              id: true,
              snapshotName: true,
              snapshotJerseyNumber: true,
            },
          },
        },
      },
    },
  });

  if (!game) {
    return apiError("Game not found", 404);
  }

  const role = game.ownerId === session.user.id ? "OWNER" : "COLLABORATOR";
  const clock = resolveClock(game);

  let remainingSeconds = clock.remainingSeconds;
  let clockRunning = game.clockRunning;

  if (clock.expired && game.clockRunning) {
    await prisma.game.update({
      where: { id: game.id },
      data: {
        periodSecondsRemaining: 0,
        clockRunning: false,
        clockLastStartedAt: null,
      },
    });

    remainingSeconds = 0;
    clockRunning = false;
  }

  const boxScore = buildBoxScore(game.rosterPlayers, game.events);

  return NextResponse.json({
    game: {
      id: game.id,
      shareCode: game.shareCode,
      status: game.status,
      currentPeriod: game.currentPeriod,
      periodSecondsRemaining: remainingSeconds,
      clockRunning,
      version: game.version,
      opponentTeamName: game.opponentTeamName,
      trackedTeam: game.trackedTeam,
      owner: game.owner,
      role,
      collaborators: game.collaborators,
      startedAt: game.startedAt,
      finalizedAt: game.finalizedAt,
    },
    roster: game.rosterPlayers,
    events: game.events,
    stats: boxScore,
    permissions: {
      canControlClock: role === "OWNER" && game.status === "LIVE",
      canDeleteAnyEvent: role === "OWNER",
      canDeleteOwnEvent: true,
      canLogEvents: game.status === "LIVE",
      canFinalize: role === "OWNER",
      canTogglePlaying: role === "OWNER",
    },
  });
}
