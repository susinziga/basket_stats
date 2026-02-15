import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { findGameWithRole, isOwner } from "@/lib/game-helpers";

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
    return apiError("Only the owner can finalize", 403);
  }

  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      status: "FINAL",
      finalizedAt: new Date(),
      clockRunning: false,
      clockLastStartedAt: null,
      version: { increment: 1 },
    },
    select: {
      status: true,
      finalizedAt: true,
      version: true,
    },
  });

  return NextResponse.json(updated);
}
