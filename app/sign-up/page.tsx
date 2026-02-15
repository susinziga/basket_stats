import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { getServerSession } from "@/lib/session";

export default async function SignUpPage() {
  const session = await getServerSession();
  if (session?.user?.id) {
    redirect("/");
  }

  return (
    <main className="page page-narrow stack">
      <h1>Create Account</h1>
      <SignUpForm />
      <p className="muted">
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </main>
  );
}
