'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Button, ErrorText, Field } from '@/components/ui';
import { enrollTotp, totpSetup, verifyTotp } from '@/lib/mfa';
import type { TotpEnrollment, TotpSetup } from '@/lib/mfa';
import { createClient } from '@/lib/supabase/client';

const LOAD_ERROR =
  'No se pudo consultar la verificación. Recarga esta página para intentarlo de nuevo.';

function useVerification() {
  const router = useRouter();
  const [setup, setSetup] = useState<TotpSetup>();
  const [enrollment, setEnrollment] = useState<TotpEnrollment>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    let mounted = true;
    void totpSetup(createClient().auth.mfa).then((result) => {
      if (mounted) setSetup(result);
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function enroll(): Promise<void> {
    setBusy(true);
    setError(undefined);
    const result = await enrollTotp(() => createClient().auth.mfa.enroll({ factorType: 'totp' }));
    if (result === undefined) setError('No se pudo preparar el código. Intenta de nuevo.');
    else {
      setEnrollment(result);
      setSetup({ kind: 'factor', id: result.id });
    }
    setBusy(false);
  }

  async function verify(form: FormData): Promise<void> {
    if (setup?.kind !== 'factor') return;
    const code = form.get('code');
    if (typeof code !== 'string') return;
    setBusy(true);
    setError(undefined);
    const verified = await verifyTotp(createClient().auth.mfa, { id: setup.id, code });
    if (verified) {
      setEnrollment(undefined);
      router.replace('/clientes');
      router.refresh();
    } else setError('No se pudo verificar. Revisa el código e intenta de nuevo.');
    setBusy(false);
  }

  return { setup, enrollment, busy, error, enroll, verify };
}

export function VerificationForm(): JSX.Element {
  const { setup, enrollment, busy, error, enroll, verify } = useVerification();
  return (
    <div className="space-y-4">
      {setup === undefined ? <p role="status">Consultando verificación…</p> : null}
      {setup?.kind === 'error' ? <ErrorText>{LOAD_ERROR}</ErrorText> : null}
      {setup?.kind === 'enroll' ? (
        <Button type="button" disabled={busy} onClick={() => void enroll()}>
          Configurar aplicación de autenticación
        </Button>
      ) : null}
      {enrollment === undefined ? null : <EnrollmentDetails enrollment={enrollment} />}
      {setup?.kind === 'factor' ? (
        <form action={verify} className="space-y-4">
          <Field
            label="Código de 6 números"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
          <Button type="submit" disabled={busy}>
            {busy ? 'Verificando…' : 'Verificar'}
          </Button>
        </form>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function EnrollmentDetails({ enrollment }: { enrollment: TotpEnrollment }): JSX.Element {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-3">
      <p>
        Escanea este QR con tu aplicación. Si no puedes escanearlo, introduce la clave de
        configuración.
      </p>
      <Image
        src={enrollment.qr}
        width={200}
        height={200}
        unoptimized
        alt="QR para configurar tu autenticador"
      />
      <Field
        label="Clave de configuración"
        type={visible ? 'text' : 'password'}
        value={enrollment.secret}
        readOnly
        autoComplete="off"
      />
      <Button
        type="button"
        variant="secondary"
        aria-pressed={visible}
        onClick={() => {
          setVisible(!visible);
        }}
      >
        {visible ? 'Ocultar clave' : 'Mostrar clave para configuración manual'}
      </Button>
    </div>
  );
}
