"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { signUpSchema } from "@/lib/auth-validation";

type FieldErrors = Partial<
  Record<"username" | "email" | "password" | "confirmPassword" | "form", string>
>;

function toFieldErrors(error: unknown): FieldErrors {
  if (!error || typeof error !== "object" || !("issues" in error)) {
    return { form: "Invalid registration details." };
  }

  const issues = (error as { issues?: Array<{ path?: string[]; message: string }> }).issues ?? [];
  const next: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path?.[0];
    if (
      key === "username" ||
      key === "email" ||
      key === "password" ||
      key === "confirmPassword"
    ) {
      if (!next[key]) {
        next[key] = issue.message;
      }
    }
  }

  if (!next.username && !next.email && !next.password && !next.confirmPassword) {
    next.form = "Invalid registration details.";
  }

  return next;
}

function mapAuthError(message: string): FieldErrors {
  const lower = message.toLowerCase();
  if (lower.includes("username")) {
    return { username: message };
  }
  if (lower.includes("email")) {
    return { email: message };
  }
  if (lower.includes("password")) {
    return { password: message };
  }
  return { form: message };
}

export function SignUpForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const parsed = signUpSchema.safeParse({
      username,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await authClient.signUp.email({
        name: parsed.data.username,
        username: parsed.data.username,
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (result.error) {
        setErrors(mapAuthError(result.error.message ?? "Unable to create account"));
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrors({ form: "Registration failed. Please try again." });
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
        <span>Email</span>
        <input
          autoComplete="email"
          className="input"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
        />
        {errors.email ? <p className="error-text">{errors.email}</p> : null}
      </label>

      <label className="stack-tight">
        <span>Password</span>
        <input
          autoComplete="new-password"
          className="input"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {errors.password ? <p className="error-text">{errors.password}</p> : null}
      </label>

      <label className="stack-tight">
        <span>Confirm Password</span>
        <input
          autoComplete="new-password"
          className="input"
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
        />
        {errors.confirmPassword ? <p className="error-text">{errors.confirmPassword}</p> : null}
      </label>

      {errors.form ? <p className="error-text">{errors.form}</p> : null}

      <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creating account..." : "Create Account"}
      </button>
    </form>
  );
}
