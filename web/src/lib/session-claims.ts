// What a verified session token says about the account: who it is, which client portfolio it
// works in, and whether it still has to replace the temporary password it was created with.
import { z } from 'zod';

export interface SessionClaims {
  /** The signed in account. */
  readonly userId: string;
  /** The client portfolio it works in: its own agent row, or the one it was added to. */
  readonly agentId: string;
  /** Created by the portfolio's admin with a temporary password that is not replaced yet. */
  readonly mustChangePassword: boolean;
}

const claimsSchema = z.object({
  sub: z.string().min(1),
  tenant_id: z.string().min(1).optional().catch(undefined),
  app_metadata: z
    .object({ must_change_password: z.boolean().optional().catch(undefined) })
    .optional()
    .catch(undefined),
});

/**
 * The access token hook writes the portfolio as tenant_id. A token without it (issued before the
 * hook knew the account) falls back to the user id, which is the portfolio for its owner. RLS still
 * decides what each session can read, so a stale claim never widens access.
 */
export function readSessionClaims(claims: unknown): SessionClaims | null {
  const parsed = claimsSchema.safeParse(claims);
  if (!parsed.success) return null;
  const { sub, tenant_id: tenant, app_metadata: app } = parsed.data;
  return {
    userId: sub,
    agentId: tenant ?? sub,
    mustChangePassword: app?.must_change_password === true,
  };
}
