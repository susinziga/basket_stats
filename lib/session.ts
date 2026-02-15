import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export async function getServerSession() {
  const headersList = await headers();
  return auth.api.getSession({ headers: headersList });
}

export async function getRequestSession(request: Request) {
  return auth.api.getSession({ headers: request.headers });
}

export function getRequestIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? null;
  }

  return request.headers.get("x-real-ip");
}

export function getRequestUserAgent(request: Request): string | null {
  return request.headers.get("user-agent");
}
