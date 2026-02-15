import { NextResponse } from "next/server";
import { z } from "zod";
import { EVENT_TYPES, GAME_SIDES, TRACKED_PLAYER_EVENT_TYPES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { findGameWithRole, resolveClock } from "@/lib/game-helpers";

const createEventSchema = z.object({
  side: z.enum(GAME_SIDES),
  eventType: z.enum(EVENT_TYPES),
  primaryRosterPlayerId: z.string().nullable().optional(),
  secondaryRosterPlayerId: z.string().nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ gameId: string }> },
) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const { gameId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON payload");
  }

  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  const payload = parsed.data;
  const access = await findGameWithRole(prisma, gameId, session.user.id);
  if (!access) {
    return apiError("Game not found", 404);
  }

  if (access.game.status !== "LIVE") {
    return apiError("Game is finalized", 400);
  }

  if (payload.eventType === "SUBSTITUTION") {
    return apiError("Use the substitution endpoint for substitution events");
  }

  const clock = resolveClock(access.game);
  const remaining = clock.expired ? 0 : clock.remainingSeconds;

  if (clock.expired && access.game.clockRunning) {
    await prisma.game.update({
      where: { id: gameId },
      data: {
        periodSecondsRemaining: 0,
        clockRunning: false,
        clockLastStartedAt: null,
      },
    });
  }

  let primaryPlayerId: string | null = payload.primaryRosterPlayerId ?? null;

  if (payload.side === "TRACKED" && TRACKED_PLAYER_EVENT_TYPES.has(payload.eventType)) {
    if (!primaryPlayerId) {
      return apiError("A tracked-team player on the floor is required for this event");
    }

    const rosterPlayer = await prisma.gameRosterPlayer.findUnique({
      where: { id: primaryPlayerId },
      select: {
        id: true,
        gameId: true,
        isPlaying: true,
        isOnFloor: true,
      },
    });

    if (!rosterPlayer || rosterPlayer.gameId !== gameId) {
      return apiError("Invalid player for this game");
    }

    if (!rosterPlayer.isPlaying || !rosterPlayer.isOnFloor) {
      return apiError("Selected player must be on the floor and marked as playing");
    }
  }

  if (payload.side === "OPPONENT") {
    primaryPlayerId = null;
  }

  const result = await prisma.$transaction(async (tx) => {
    const event = await tx.gameEvent.create({
      data: {
        gameId,
        period: access.game.currentPeriod,
        clockSecondsRemaining: remaining,
        side: payload.side,
        eventType: payload.eventType,
        primaryRosterPlayerId: primaryPlayerId,
        secondaryRosterPlayerId: null,
        trackedByUserId: session.user.id,
      },
    });

    await tx.gameEventAudit.create({
      data: {
        gameId,
        eventId: event.id,
        action: "CREATE",
        actorUserId: session.user.id,
        payloadJson: {
          side: payload.side,
          eventType: payload.eventType,
          primaryRosterPlayerId: primaryPlayerId,
        },
      },
    });

    const game = await tx.game.update({
      where: { id: gameId },
      data: { version: { increment: 1 } },
      select: { version: true },
    });

    return { event, version: game.version };
  });

  return NextResponse.json(result, { status: 201 });
}
