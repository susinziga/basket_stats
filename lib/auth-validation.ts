import { z } from "zod";
import { USERNAME_REGEX } from "@/lib/constants";

export const usernameSchema = z
  .string()
  .trim()
  .regex(USERNAME_REGEX, "Username must be 3-20 chars: lowercase letters, numbers, underscore.");

export const signInSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, "Password is required."),
});

export const signUpSchema = z
  .object({
    username: usernameSchema,
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(8, "Password must be at least 8 characters.").max(128),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });
