import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { findGameWithRole, isOwner } from "@/lib/game-helpers";

const playingSchema = z.object({
  isPlaying: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ gameId: string; rosterPlayerId: string }> },
) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const { gameId, rosterPlayerId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON payload");
  }

  const parsed = playingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  const access = await findGameWithRole(prisma, gameId, session.user.id);
  if (!access) {
    return apiError("Game not found", 404);
  }

  if (!isOwner(access.role)) {
    return apiError("Only owner can change playing status", 403);
  }

  if (access.game.status !== "LIVE") {
    return apiError("Game is finalized", 400);
  }

  const rosterPlayer = await prisma.gameRosterPlayer.findUnique({
    where: { id: rosterPlayerId },
  });

  if (!rosterPlayer || rosterPlayer.gameId !== gameId) {
    return apiError("Roster player not found", 404);
  }

  if (!parsed.data.isPlaying && rosterPlayer.isOnFloor) {
    return apiError("Cannot mark an on-floor player as not playing");
  }

  const result = await prisma.$transaction(async (tx) => {
    const updatedRoster = await tx.gameRosterPlayer.update({
      where: { id: rosterPlayerId },
      data: {
        isPlaying: parsed.data.isPlaying,
      },
    });

    const game = await tx.game.update({
      where: { id: gameId },
      data: { version: { increment: 1 } },
      select: { version: true },
    });

    return { rosterPlayer: updatedRoster, version: game.version };
  });

  return NextResponse.json(result);
}
