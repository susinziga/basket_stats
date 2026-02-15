import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";
import { generateShareCode } from "@/lib/game-helpers";

const newPlayerSchema = z.object({
  name: z.string().min(1).max(60),
  jerseyNumber: z.number().int().min(0).max(99),
  isPlaying: z.boolean().default(true),
  isStarter: z.boolean().default(false),
});

const createGameSchema = z.object({
  trackedTeamId: z.string().min(1),
  opponentTeamName: z.string().min(1).max(80),
  newPlayers: z.array(newPlayerSchema).default([]),
  dnpPlayerIds: z.array(z.string()).default([]),
  starterPlayerIds: z.array(z.string()).default([]),
});

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}

export async function GET(request: Request) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const games = await prisma.game.findMany({
    where: {
      OR: [
        { ownerId: session.user.id },
        { collaborators: { some: { userId: session.user.id } } },
      ],
    },
    include: {
      trackedTeam: {
        select: { name: true },
      },
      owner: {
        select: { id: true, username: true, name: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({ games });
}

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

  const parsed = createGameSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  const payload = parsed.data;

  const team = await prisma.team.findUnique({
    where: { id: payload.trackedTeamId },
    include: {
      players: {
        orderBy: { jerseyNumber: "asc" },
      },
    },
  });

  if (!team || team.ownerId !== session.user.id) {
    return apiError("Team not found", 404);
  }

  const jerseyNumbers = new Set(team.players.map((player) => player.jerseyNumber));
  for (const player of payload.newPlayers) {
    if (jerseyNumbers.has(player.jerseyNumber)) {
      return apiError(`Jersey number ${player.jerseyNumber} already exists`);
    }
    jerseyNumbers.add(player.jerseyNumber);
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const shareCode = generateShareCode();

    try {
      const game = await prisma.$transaction(async (tx) => {
        const createdNewPlayers: Array<{
          id: string;
          isPlaying: boolean;
          isStarter: boolean;
        }> = [];

        for (const player of payload.newPlayers) {
          const createdPlayer = await tx.teamPlayer.create({
            data: {
              teamId: team.id,
              name: player.name.trim(),
              jerseyNumber: player.jerseyNumber,
            },
          });

          createdNewPlayers.push({
            id: createdPlayer.id,
            isPlaying: player.isPlaying,
            isStarter: player.isStarter,
          });
        }

        const finalTeamPlayers = await tx.teamPlayer.findMany({
          where: { teamId: team.id },
        });

        const allIds = new Set(finalTeamPlayers.map((player) => player.id));
        const starterIds = new Set(payload.starterPlayerIds);
        const dnpIds = new Set(payload.dnpPlayerIds);

        for (const player of createdNewPlayers) {
          if (!player.isPlaying) {
            dnpIds.add(player.id);
          }

          if (player.isStarter) {
            starterIds.add(player.id);
          }
        }

        if (starterIds.size !== 5) {
          throw new Error("Exactly 5 unique starters are required");
        }

        for (const starterId of starterIds) {
          if (!allIds.has(starterId)) {
            throw new Error("Starter player not found in selected team");
          }

          if (dnpIds.has(starterId)) {
            throw new Error("A starter cannot be marked as not playing");
          }
        }

        for (const dnpId of dnpIds) {
          if (!allIds.has(dnpId)) {
            throw new Error("Invalid DNP player selection");
          }
        }

        const createdGame = await tx.game.create({
          data: {
            ownerId: session.user.id,
            trackedTeamId: team.id,
            opponentTeamName: payload.opponentTeamName.trim(),
            shareCode,
            status: "LIVE",
            currentPeriod: 1,
            periodSecondsRemaining: 600,
            clockRunning: false,
            startedAt: new Date(),
            collaborators: {
              create: {
                userId: session.user.id,
              },
            },
          },
        });

        await tx.gameRosterPlayer.createMany({
          data: finalTeamPlayers.map((player) => ({
            gameId: createdGame.id,
            teamPlayerId: player.id,
            snapshotName: player.name,
            snapshotJerseyNumber: player.jerseyNumber,
            isPlaying: !dnpIds.has(player.id),
            isOnFloor: starterIds.has(player.id),
          })),
        });

        return createdGame;
      });

      return NextResponse.json(
        {
          game: {
            id: game.id,
            shareCode: game.shareCode,
          },
        },
        { status: 201 },
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        continue;
      }

      if (error instanceof Error) {
        return apiError(error.message);
      }

      return apiError("Failed to create game");
    }
  }

  return apiError("Could not create a unique share code. Please retry.", 500);
}
