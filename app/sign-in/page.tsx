import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getServerSession } from "@/lib/session";

export default async function SignInPage() {
  const session = await getServerSession();
  if (session?.user?.id) {
    redirect("/");
  }

  return (
    <main className="page page-narrow stack">
      <h1>Sign In</h1>
      <SignInForm />
      <p className="muted">
        No account yet? <Link href="/sign-up">Create one</Link>
      </p>
    </main>
  );
}
