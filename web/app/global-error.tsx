'use client';

// Replaces the root layout when it fails, so it brings its own <html>.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
        <h1>Algo deu errado</h1>
        <p>Não foi possível carregar o Shiori.</p>
        <button onClick={() => retry()}>Tentar de novo</button>
      </body>
    </html>
  );
}
