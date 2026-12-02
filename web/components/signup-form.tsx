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
import { MIN_PASSWORD_LENGTH, SignupSchema } from '@/lib/auth-schemas';
import { authErrorMessage } from '@/lib/labels';

export function SignupForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof SignupSchema>>({ resolver: zodResolver(SignupSchema) });

  async function onSubmit(values: z.infer<typeof SignupSchema>) {
    setFormError(null);
    const { error } = await authClient.signUp.email(values);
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
        id="name"
        label="Nome"
        autoComplete="name"
        error={errors.name?.message}
        {...register('name')}
      />
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <FormField
        id="password"
        label="Senha"
        type="password"
        autoComplete="new-password"
        hint={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres.`}
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" disabled={isSubmitting} className="mt-1 w-full">
        {isSubmitting ? 'Criando conta…' : 'Criar conta'}
      </Button>
      <AuthSwitch question="Já tem conta?" href="/login" label="Entrar" />
    </form>
  );
}
