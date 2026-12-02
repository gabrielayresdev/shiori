import type { Metadata } from 'next';
import { SignupForm } from '@/components/signup-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Criar conta · Shiori' };

export default function SignupPage() {
  return (
    <Card className="[--card-spacing:--spacing(6)]">
      <CardHeader className="gap-0.5">
        <CardTitle>Criar conta</CardTitle>
        <CardDescription className="t-small">
          O cadastro é só por convite: use o email que foi liberado.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignupForm />
      </CardContent>
    </Card>
  );
}
