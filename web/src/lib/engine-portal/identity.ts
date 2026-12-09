import { appRoleSchema, uuidSchema } from '@insurance-agent-platform/contracts';
import type { AppRole } from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import type { PortalResult } from './result';

/** Applied only to getClaims' verified result, not to JWT JSON decoded by the browser. */
export function portalIdentity(claims: unknown, requireMfa = true): PortalResult<{
  readonly tenantId: string;
  readonly role: AppRole;
}> {
  const parsed = z
    .object({
      aal: z.string(),
      tenant_id: uuidSchema,
      app_role: appRoleSchema,
    })
    .safeParse(claims);
  if (!parsed.success) return { ok: false, error: 'forbidden' };
  if (parsed.data.aal !== 'aal2') {
    if (requireMfa) return { ok: false, error: 'mfa' };
    if (parsed.data.aal !== 'aal1') return { ok: false, error: 'forbidden' };
  }
  return { ok: true, value: { tenantId: parsed.data.tenant_id, role: parsed.data.app_role } };
}
