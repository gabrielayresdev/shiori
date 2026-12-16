'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { ChangePasswordSchema } from '@/lib/auth-schemas';
import { authErrorMessage } from '@/lib/labels';

type Result = { kind: 'success' | 'error'; message: string };

export function ChangePasswordForm() {
  const router = useRouter();
  const [result, setResult] = useState<Result | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof ChangePasswordSchema>>({
    resolver: zodResolver(ChangePasswordSchema),
  });

  async function onSubmit({ currentPassword, newPassword }: z.infer<typeof ChangePasswordSchema>) {
    setResult(null);
    const { error } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    if (error) {
      setResult({ kind: 'error', message: authErrorMessage(error) });
      return;
    }
    reset();
    setResult({
      kind: 'success',
      message: 'Senha alterada. As outras sessões foram encerradas e as chaves do MCP, revogadas.',
    });
    // The password change also revoked the MCP keys (RF17): reload their card.
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <FormField
        id="currentPassword"
        label="Senha atual"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <FormField
        id="newPassword"
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />
      <FormField
        id="confirmPassword"
        label="Confirmar nova senha"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      {result && (
        <p
          className={
            result.kind === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'
          }
          role="status"
        >
          {result.message}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="justify-self-start">
        {isSubmitting ? 'Salvando…' : 'Alterar senha'}
      </Button>
    </form>
  );
}
