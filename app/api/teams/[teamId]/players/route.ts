import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, requireApiSession } from "@/lib/api-helpers";

const createPlayerSchema = z.object({
  name: z.string().min(1).max(60),
  jerseyNumber: z.number().int().min(0).max(99),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string }> },
) {
  const session = await requireApiSession(request);
  if (!session) {
    return apiError("Unauthorized", 401);
  }

  const { teamId } = await context.params;

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { id: true, ownerId: true },
  });

  if (!team || team.ownerId !== session.user.id) {
    return apiError("Team not found", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON payload");
  }

  const parsed = createPlayerSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid payload");
  }

  try {
    const player = await prisma.teamPlayer.create({
      data: {
        teamId,
        name: parsed.data.name.trim(),
        jerseyNumber: parsed.data.jerseyNumber,
      },
    });

    return NextResponse.json({ player }, { status: 201 });
  } catch {
    return apiError("Jersey number already exists for this team");
  }
}
