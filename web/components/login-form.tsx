'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { AuthSwitch } from '@/components/auth-switch';
import { FormAlert } from '@/components/form-alert';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { LoginSchema } from '@/lib/auth-schemas';
import { authErrorMessage } from '@/lib/labels';

export function LoginForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof LoginSchema>>({ resolver: zodResolver(LoginSchema) });

  async function onSubmit(values: z.infer<typeof LoginSchema>) {
    setFormError(null);
    const { error } = await authClient.signIn.email(values);
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="voce@email.com"
        error={errors.email?.message}
        {...register('email')}
      />
      <FormField
        id="password"
        label="Senha"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" disabled={isSubmitting} className="mt-1 w-full">
        {isSubmitting ? 'Entrando…' : 'Entrar'}
      </Button>
      <AuthSwitch question="Recebeu um convite?" href="/signup" label="Criar conta" />
    </form>
  );
}
