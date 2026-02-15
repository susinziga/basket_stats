import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinGameForm } from "@/components/dashboard/join-game-form";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const [teams, games] = await Promise.all([
    prisma.team.findMany({
      where: { ownerId: session.user.id },
      include: {
        players: {
          orderBy: { jerseyNumber: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.game.findMany({
      where: {
        OR: [
          { ownerId: session.user.id },
          { collaborators: { some: { userId: session.user.id } } },
        ],
      },
      include: {
        trackedTeam: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <main className="page stack">
      <div className="split-row">
        <div>
          <h1>Basketball Tracker</h1>
          <p className="muted">Welcome back, {session.user.username ?? session.user.name}.</p>
        </div>
        <SignOutButton />
      </div>

      <div className="inline-actions">
        <Link className="btn btn-primary" href="/games/new">
          Start New Game
        </Link>
        <Link className="btn" href="/teams/new">
          Create Team
        </Link>
      </div>

      <div className="grid-main">
        <div className="stack">
          <div className="card stack-tight">
            <h2>Your Teams</h2>
            {teams.length === 0 ? <p className="muted">No teams yet.</p> : null}
            <div className="stack-tight">
              {teams.map((team) => (
                <div className="card" key={team.id}>
                  <div className="split-row">
                    <h3>{team.name}</h3>
                    <span className="pill">{team.players.length} players</span>
                  </div>
                  <p className="muted">
                    {team.players
                      .slice(0, 8)
                      .map((player) => `#${player.jerseyNumber} ${player.name}`)
                      .join(" | ")}
                    {team.players.length > 8 ? " ..." : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="stack">
          <JoinGameForm />

          <div className="card stack-tight">
            <h2>Recent Games</h2>
            {games.length === 0 ? <p className="muted">No games yet.</p> : null}
            <div className="stack-tight">
              {games.map((game) => (
                <Link className="card" href={`/games/${game.id}/live`} key={game.id}>
                  <div className="split-row">
                    <strong>
                      {game.trackedTeam.name} vs {game.opponentTeamName}
                    </strong>
                    <span className="pill">{game.status}</span>
                  </div>
                  <p className="muted">Code: {game.shareCode}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
