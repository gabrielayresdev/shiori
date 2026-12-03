import type { Metadata } from 'next';
import { LoginForm } from '@/components/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Entrar · Shiori' };

export default function LoginPage() {
  return (
    <Card className="[--card-spacing:--spacing(6)]">
      <CardHeader className="gap-0.5">
        <CardTitle>Entrar</CardTitle>
        <CardDescription className="t-small">Continue de onde você parou.</CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
      </CardContent>
    </Card>
  );
}
