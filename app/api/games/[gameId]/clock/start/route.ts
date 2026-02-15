import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { findGameWithRole, isOwner, resolveClock } from "@/lib/game-helpers";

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
    return apiError("Only the owner can control the clock", 403);
  }

  if (access.game.status !== "LIVE") {
    return apiError("Game is not live", 400);
  }

  const clock = resolveClock(access.game);
  if (clock.remainingSeconds <= 0) {
    return apiError("Period is over. Move to the next period.", 400);
  }

  if (access.game.clockRunning) {
    return NextResponse.json({
      clockRunning: true,
      periodSecondsRemaining: clock.remainingSeconds,
      version: access.game.version,
    });
  }

  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      clockRunning: true,
      clockLastStartedAt: new Date(),
      version: { increment: 1 },
    },
    select: {
      version: true,
    },
  });

  return NextResponse.json({
    clockRunning: true,
    periodSecondsRemaining: clock.remainingSeconds,
    version: updated.version,
  });
}
