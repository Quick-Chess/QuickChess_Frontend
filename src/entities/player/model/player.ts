/**
 * Players and accounts as the backend sends them (zod schemas; the types come from them).
 * Mirrors the backend's src/services/auth.service.ts and src/game/types.ts (#39 may later share
 * them as a package).
 */
import { z } from 'zod';

/** Dates arrive as ISO strings (JSON has no Date type) and stay strings in the app. */
export const isoDateSchema = z.iso.datetime({ offset: true });

/** A player as the backend shows them: the username (ids are never sent). */
export const playerSchema = z.object({ name: z.string() });
export type Player = z.infer<typeof playerSchema>;

/** An account as the backend returns it (no id, never the password hash). */
export const userSchema = z.object({
  username: z.string(),
  email: z.string(),
  createdAt: isoDateSchema,
});
export type User = z.infer<typeof userSchema>;

/**
 * GET /me, and better-auth's sign-up and sign-in (POST /api/auth/sign-up/email,
 * /api/auth/sign-in/username, /api/auth/sign-in/email; their other fields are ignored). The
 * session itself is in the httpOnly session cookie, which page code cannot read; the browser
 * sends it with every backend call.
 */
export const authResultSchema = z.object({ user: userSchema });
export type AuthResult = z.infer<typeof authResultSchema>;
