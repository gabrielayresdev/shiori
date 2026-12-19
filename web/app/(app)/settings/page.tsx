import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookmarkletCard } from '@/components/bookmarklet-card';
import { ChangePasswordForm } from '@/components/change-password-form';
import { LlmSettingsForm } from '@/components/llm-settings-form';
import { McpKeysCard } from '@/components/mcp-keys-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api';
import { MCP_KEYS_LOAD_ERROR } from '@/lib/labels';
import type { LlmProviderModels, LlmSettings } from '@/lib/llm-settings';
import type { McpKeysResponse } from '@/lib/mcp-keys';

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
          <CardTitle>Importar pelo navegador</CardTitle>
          <CardDescription>
            Alguns sites, como o Glassdoor, bloqueiam a leitura automática. Este botão lê a vaga na
            sua própria aba e a envia para a importação.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BookmarkletCard />
        </CardContent>
      </Card>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Chaves do MCP</CardTitle>
          <CardDescription>
            Deixam um assistente (Claude Code, conectores do claude.ai) listar as vagas salvas e
            salvar vagas novas. Cada chave pode ser revogada a qualquer momento, e trocar a senha revoga todas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
            <McpKeysSection />
          </Suspense>
        </CardContent>
      </Card>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Senha</CardTitle>
          <CardDescription>
            Ao trocar a senha, as sessões em outros dispositivos são encerradas e as chaves do MCP são revogadas.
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

async function McpKeysSection() {
  const res = await apiFetch('/settings/mcp-keys');
  if (!res.ok) {
    console.error(`Loading MCP keys failed (${res.status})`);
    return <p className="text-sm text-destructive">{MCP_KEYS_LOAD_ERROR}</p>;
  }
  const { serverUrl, keys } = (await res.json()) as McpKeysResponse;
  // Request time, as on the home page, so relative dates match on hydration.
  // eslint-disable-next-line react-hooks/purity -- request time, not a re-render
  const now = Date.now();
  return <McpKeysCard serverUrl={serverUrl} keys={keys} now={now} />;
}
