import Link from "next/link";
import { redirect } from "next/navigation";
import { LiveGameClient } from "@/components/games/live-game-client";
import { getServerSession } from "@/lib/session";

export default async function LiveGamePage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const { gameId } = await params;

  return (
    <main className="page stack">
      <div className="split-row">
        <h1>Live Game Tracker</h1>
        <Link className="btn" href="/">
          Back
        </Link>
      </div>
      <LiveGameClient gameId={gameId} />
    </main>
  );
}
