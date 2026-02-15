import Link from "next/link";
import { redirect } from "next/navigation";
import { NewGameForm } from "@/components/games/new-game-form";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";

export default async function NewGamePage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/sign-in");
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

  return (
    <main className="page stack">
      <div className="split-row">
        <h1>Start New Game</h1>
        <Link className="btn" href="/">
          Back
        </Link>
      </div>
      <NewGameForm teams={teams} />
    </main>
  );
}
