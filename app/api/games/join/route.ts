import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";

const joinSchema = z.object({
  shareCode: z.string().trim().min(6).max(12),
});

export async function POST(request: Request) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON payload");
  }

  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  const shareCode = parsed.data.shareCode.toUpperCase();
  const game = await prisma.game.findUnique({
    where: { shareCode },
    select: {
      id: true,
      status: true,
    },
  });

  if (!game || game.status !== "LIVE") {
    return apiError("Live game not found for this share code", 404);
  }

  await prisma.gameCollaborator.upsert({
    where: {
      gameId_userId: {
        gameId: game.id,
        userId: session.user.id,
      },
    },
    update: {},
    create: {
      gameId: game.id,
      userId: session.user.id,
    },
  });

  return NextResponse.json({ gameId: game.id });
}
