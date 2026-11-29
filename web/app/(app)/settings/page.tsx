import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChangePasswordForm } from '@/components/change-password-form';
import { LlmSettingsForm } from '@/components/llm-settings-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api';
import type { LlmProviderModels, LlmSettings } from '@/lib/llm-settings';

export const metadata: Metadata = { title: 'Configurações · Shiori' };

export default function SettingsPage() {
  return (
    <section className="grid gap-6">
      <h1 className="text-xl font-semibold">Configurações</h1>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Extração com LLM</CardTitle>
          <CardDescription>
            Modelo usado para ler as vagas importadas. A chave é validada ao salvar e não é exibida
            de novo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Reads the session cookie, so it must stream behind a boundary. */}
          <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
            <LlmSettingsSection />
          </Suspense>
        </CardContent>
      </Card>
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

async function LlmSettingsSection() {
  const [settingsRes, modelsRes] = await Promise.all([
    apiFetch('/settings/llm'),
    apiFetch('/settings/llm/models'),
  ]);
  // Show the failure inside the card so the password form stays usable.
  if (!settingsRes.ok || !modelsRes.ok) {
    console.error(`Loading LLM settings failed (${settingsRes.status}/${modelsRes.status})`);
    return (
      <p className="text-sm text-destructive">
        Não foi possível carregar a configuração. Recarregue a página para tentar de novo.
      </p>
    );
  }
  const { settings } = (await settingsRes.json()) as { settings: LlmSettings | null };
  const { providers } = (await modelsRes.json()) as { providers: LlmProviderModels[] };
  // Remount when the saved settings change so the form's state starts from them.
  return (
    <LlmSettingsForm key={settings?.updatedAt ?? 'new'} settings={settings} providers={providers} />
  );
}
