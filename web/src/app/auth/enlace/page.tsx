import type { JSX } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { SignInFromLink } from './sign-in-from-link';

// Landing for the sign-in link a new account gets by email when the admin creates it.
export default function EnlacePage(): JSX.Element {
  return (
    <AuthCard title="Entrando…">
      <SignInFromLink />
    </AuthCard>
  );
}
