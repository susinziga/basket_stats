import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { canAdvancePeriod, defaultPeriodSeconds, findGameWithRole, isOwner } from "@/lib/game-helpers";

export async function POST(
  request: Request,
  context: { params: Promise<{ gameId: string }> },
) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const { gameId } = await context.params;
  const access = await findGameWithRole(prisma, gameId, session.user.id);

  if (!access) {
    return apiError("Game not found", 404);
  }

  if (!isOwner(access.role)) {
    return apiError("Only the owner can change period", 403);
  }

  if (access.game.status !== "LIVE") {
    return apiError("Game is not live", 400);
  }

  if (!canAdvancePeriod(access.game.currentPeriod)) {
    return apiError("Game is already in the last period", 400);
  }

  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      currentPeriod: { increment: 1 },
      periodSecondsRemaining: defaultPeriodSeconds(),
      clockRunning: false,
      clockLastStartedAt: null,
      version: { increment: 1 },
    },
    select: {
      currentPeriod: true,
      periodSecondsRemaining: true,
      version: true,
    },
  });

  return NextResponse.json(updated);
}
