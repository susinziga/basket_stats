import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/session";

export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireApiSession(request: Request) {
  const session = await getRequestSession(request);
  if (!session?.user?.id) {
    return null;
  }

  return session;
}

export function parseParams(params: unknown): Record<string, string> {
  if (!params || typeof params !== "object") {
    return {};
  }

  return params as Record<string, string>;
}
