'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { SIGN_OUT_ERROR } from '@/lib/labels';

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      setFailed(true);
      return;
    }
    router.replace('/login');
    router.refresh();
  }

  return (
    <>
      {failed && (
        <span className="text-destructive" role="alert">
          {SIGN_OUT_ERROR}
        </span>
      )}
      <Button variant="ghost" size="sm" onClick={signOut} disabled={pending}>
        Sair
      </Button>
    </>
  );
}
