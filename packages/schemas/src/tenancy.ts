import { z } from "zod";
import { ROLES } from "./enums";

export const emailSchema = z.email().toLowerCase().trim();

/** Minimum 12 characters, at least one letter and one digit — checked again server-side. */
export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .max(256)
  .refine((v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v), {
    message: "Password must contain at least one letter and one digit.",
  });

export const signUpInputSchema = z.object({
  tenantName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  password: passwordSchema,
});
export type SignUpInput = z.infer<typeof signUpInputSchema>;

export const signInInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(256),
  totpCode: z
    .union([z.string().regex(/^\d{6}$/), z.literal("")])
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
});
export type SignInInput = z.infer<typeof signInInputSchema>;

export const inviteMemberInputSchema = z.object({
  email: emailSchema,
  role: z.enum(ROLES).exclude(["OWNER"]),
});
export type InviteMemberInput = z.infer<typeof inviteMemberInputSchema>;

export const tenantIdSchema = z.uuid();
export const userIdSchema = z.uuid();
