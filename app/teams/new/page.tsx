import Link from "next/link";
import { redirect } from "next/navigation";
import { CreateTeamForm } from "@/components/teams/create-team-form";
import { getServerSession } from "@/lib/session";

export default async function NewTeamPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  return (
    <main className="page page-narrow stack">
      <div className="split-row">
        <h1>Create Team</h1>
        <Link className="btn" href="/">
          Back
        </Link>
      </div>
      <CreateTeamForm />
    </main>
  );
}
