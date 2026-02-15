"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { signInSchema } from "@/lib/auth-validation";

type FieldErrors = Partial<Record<"username" | "password" | "form", string>>;

function toFieldErrors(error: unknown): FieldErrors {
  if (!error || typeof error !== "object" || !("issues" in error)) {
    return { form: "Invalid sign-in details." };
  }

  const issues = (error as { issues?: Array<{ path?: string[]; message: string }> }).issues ?? [];
  const next: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path?.[0];
    if (key === "username" || key === "password") {
      if (!next[key]) {
        next[key] = issue.message;
      }
    }
  }

  if (!next.username && !next.password) {
    next.form = "Invalid sign-in details.";
  }

  return next;
}

function mapAuthError(message: string): FieldErrors {
  const lower = message.toLowerCase();
  if (lower.includes("username")) {
    return { username: message };
  }
  if (lower.includes("password")) {
    return { password: message };
  }
  return { form: message };
}

export function SignInForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const parsed = signInSchema.safeParse({
      username,
      password,
    });

    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.username({
        username: parsed.data.username,
        password: parsed.data.password,
      });

      if (result.error) {
        setErrors(mapAuthError(result.error.message ?? "Invalid username or password"));
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrors({ form: "Sign-in failed. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <label className="stack-tight">
        <span>Username</span>
        <input
          autoComplete="username"
          className="input"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="coach_1"
          required
        />
        {errors.username ? <p className="error-text">{errors.username}</p> : null}
      </label>

      <label className="stack-tight">
        <span>Password</span>
        <input
          autoComplete="current-password"
          className="input"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {errors.password ? <p className="error-text">{errors.password}</p> : null}
      </label>

      {errors.form ? <p className="error-text">{errors.form}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Signing in..." : "Sign In"}
      </button>
    </form>
  );
}
