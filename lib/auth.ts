import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { prisma } from "@/lib/prisma";
import { USERNAME_REGEX } from "@/lib/constants";

const betterAuthUrl = process.env.BETTER_AUTH_URL;

export const auth = betterAuth({
  appName: "Basketball Tracker",
  baseURL: betterAuthUrl,
  database: prismaAdapter(prisma, {
    provider: "mysql",
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  plugins: [
    nextCookies(),
    username({
      minUsernameLength: 3,
      maxUsernameLength: 20,
      usernameValidator: (usernameValue) => USERNAME_REGEX.test(usernameValue),
      usernameNormalization: (usernameValue) => usernameValue.toLowerCase(),
    }),
  ],
  trustedOrigins: betterAuthUrl ? [betterAuthUrl] : undefined,
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
});

export type AuthSession = typeof auth.$Infer.Session;
