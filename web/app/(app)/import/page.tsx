import type { Metadata } from 'next';
import { ImportFlow } from '@/components/import-flow';

export const metadata: Metadata = { title: 'Importar vaga · Shiori' };

export default function ImportPage() {
  return (
    <section className="grid max-w-2xl gap-6">
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Importar vaga</h1>
        <p className="text-sm text-muted-foreground">
          Cole o link da vaga. Os dados são extraídos automaticamente e você revisa antes de salvar.
        </p>
      </div>
      <ImportFlow />
    </section>
  );
}
