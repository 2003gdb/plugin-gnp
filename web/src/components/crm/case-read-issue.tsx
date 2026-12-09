import Link from 'next/link';
import type { JSX } from 'react';
import { ISSUE_TEXT, type PortalIssue } from '@/lib/engine-portal/result';

/** Only an explicit MFA failure offers verification; transport or permission failures do not. */
export function CaseReadIssue({ issue }: { readonly issue: PortalIssue }): JSX.Element {
  return (
    <>
      <p>{ISSUE_TEXT[issue]}</p>
      {issue === 'mfa' ? (
        <Link href="/verificar" className="underline">
          Verificar segundo factor
        </Link>
      ) : null}
    </>
  );
}
