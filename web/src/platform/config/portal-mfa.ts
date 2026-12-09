import 'server-only';

export function portalRequiresMfa(): boolean {
  return (process.env['PORTAL_REQUIRE_MFA'] ?? 'false') !== 'false';
}
