'use client';

import { Button } from '@/components/ui/button';

// retry() re-fetches from the server, so it recovers once the API is back.
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <section className="grid justify-items-start gap-3 p-4">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="text-muted-foreground">
        Não foi possível carregar esta página. O servidor pode estar indisponível.
      </p>
      <Button variant="outline" onClick={() => retry()}>
        Tentar de novo
      </Button>
    </section>
  );
}
