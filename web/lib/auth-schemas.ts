import { z } from 'zod';

// Must match minPasswordLength in api/src/auth/auth.ts.
export const MIN_PASSWORD_LENGTH = 10;

const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `A senha precisa de pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  .max(128, 'A senha pode ter no máximo 128 caracteres.');

export const LoginSchema = z.object({
  email: z.email('Email inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
});

export const SignupSchema = z.object({
  name: z.string().trim().min(1, 'Informe seu nome.'),
  email: z.email('Email inválido.'),
  password,
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.'),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'As senhas não conferem.',
    path: ['confirmPassword'],
  });
