import type { Metadata } from 'next';
import { ChangePasswordForm } from '@/components/change-password-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Configurações · Shiori' };

export default function SettingsPage() {
  return (
    <section className="grid gap-6">
      <h1 className="text-xl font-semibold">Configurações</h1>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Senha</CardTitle>
          <CardDescription>
            Ao trocar a senha, as sessões em outros dispositivos são encerradas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </section>
  );
}
