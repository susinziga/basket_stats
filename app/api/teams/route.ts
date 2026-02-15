import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";

const playerSchema = z.object({
  name: z.string().min(1).max(60),
  jerseyNumber: z.number().int().min(0).max(99),
});

const createTeamSchema = z.object({
  name: z.string().min(1).max(80),
  players: z.array(playerSchema).max(30).default([]),
});

export async function GET(request: Request) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const teams = await prisma.team.findMany({
    where: { ownerId: session.user.id },
    include: {
      players: {
        orderBy: { jerseyNumber: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ teams });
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

  const parsed = createTeamSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  const jerseySet = new Set<number>();
  for (const player of parsed.data.players) {
    if (jerseySet.has(player.jerseyNumber)) {
      return apiError("Jersey numbers must be unique within a team");
    }
    jerseySet.add(player.jerseyNumber);
  }

  const team = await prisma.team.create({
    data: {
      ownerId: session.user.id,
      name: parsed.data.name.trim(),
      players: {
        create: parsed.data.players.map((player) => ({
          name: player.name.trim(),
          jerseyNumber: player.jerseyNumber,
        })),
      },
    },
    include: {
      players: {
        orderBy: { jerseyNumber: "asc" },
      },
    },
  });

  return NextResponse.json({ team }, { status: 201 });
}
