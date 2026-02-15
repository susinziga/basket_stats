import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { findGameWithRole, isOwner } from "@/lib/game-helpers";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ gameId: string; eventId: string }> },
) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const { gameId, eventId } = await context.params;
  const access = await findGameWithRole(prisma, gameId, session.user.id);

  if (!access) {
    return apiError("Game not found", 404);
  }

  if (access.game.status !== "LIVE") {
    return apiError("Game is finalized", 400);
  }

  const event = await prisma.gameEvent.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      gameId: true,
      trackedByUserId: true,
      deletedAt: true,
      eventType: true,
      side: true,
      primaryRosterPlayerId: true,
      secondaryRosterPlayerId: true,
    },
  });

  if (!event || event.gameId !== gameId) {
    return apiError("Event not found", 404);
  }

  const ownsEvent = event.trackedByUserId === session.user.id;
  if (!isOwner(access.role) && !ownsEvent) {
    return apiError("You can only delete your own events", 403);
  }

  if (event.deletedAt) {
    return NextResponse.json({ success: true, alreadyDeleted: true, version: access.game.version });
  }

  const result = await prisma.$transaction(async (tx) => {
    const deletedEvent = await tx.gameEvent.update({
      where: { id: event.id },
      data: {
        deletedAt: new Date(),
        deletedByUserId: session.user.id,
      },
    });

    await tx.gameEventAudit.create({
      data: {
        gameId,
        eventId: event.id,
        action: "DELETE",
        actorUserId: session.user.id,
        payloadJson: {
          side: event.side,
          eventType: event.eventType,
          primaryRosterPlayerId: event.primaryRosterPlayerId,
          secondaryRosterPlayerId: event.secondaryRosterPlayerId,
        },
      },
    });

    const game = await tx.game.update({
      where: { id: gameId },
      data: { version: { increment: 1 } },
      select: { version: true },
    });

    return { event: deletedEvent, version: game.version };
  });

  return NextResponse.json({ success: true, ...result });
}
