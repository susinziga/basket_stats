import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { findGameWithRole, resolveClock } from "@/lib/game-helpers";

const substitutionSchema = z.object({
  outRosterPlayerId: z.string().min(1),
  inRosterPlayerId: z.string().min(1),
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

  const parsed = substitutionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  const access = await findGameWithRole(prisma, gameId, session.user.id);
  if (!access) {
    return apiError("Game not found", 404);
  }

  if (access.game.status !== "LIVE") {
    return apiError("Game is finalized", 400);
  }

  if (parsed.data.outRosterPlayerId === parsed.data.inRosterPlayerId) {
    return apiError("Substitution requires two different players");
  }

  const clock = resolveClock(access.game);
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

  const [outPlayer, inPlayer] = await Promise.all([
    prisma.gameRosterPlayer.findUnique({ where: { id: parsed.data.outRosterPlayerId } }),
    prisma.gameRosterPlayer.findUnique({ where: { id: parsed.data.inRosterPlayerId } }),
  ]);

  if (!outPlayer || !inPlayer || outPlayer.gameId !== gameId || inPlayer.gameId !== gameId) {
    return apiError("Invalid substitution players");
  }

  if (!outPlayer.isOnFloor) {
    return apiError("Outgoing player is not currently on the floor");
  }

  if (inPlayer.isOnFloor) {
    return apiError("Incoming player is already on the floor");
  }

  if (!inPlayer.isPlaying) {
    return apiError("Incoming player is marked as not playing");
  }

  const remaining = clock.expired ? 0 : clock.remainingSeconds;

  const result = await prisma.$transaction(async (tx) => {
    await tx.gameRosterPlayer.update({
      where: { id: outPlayer.id },
      data: { isOnFloor: false },
    });

    await tx.gameRosterPlayer.update({
      where: { id: inPlayer.id },
      data: { isOnFloor: true },
    });

    const event = await tx.gameEvent.create({
      data: {
        gameId,
        period: access.game.currentPeriod,
        clockSecondsRemaining: remaining,
        side: "TRACKED",
        eventType: "SUBSTITUTION",
        primaryRosterPlayerId: outPlayer.id,
        secondaryRosterPlayerId: inPlayer.id,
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
          eventType: event.eventType,
          side: event.side,
          outRosterPlayerId: outPlayer.id,
          inRosterPlayerId: inPlayer.id,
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
