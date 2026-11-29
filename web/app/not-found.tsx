import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid flex-1 place-content-center justify-items-center gap-3 p-4 text-center">
      <h1 className="text-xl font-semibold">Página não encontrada</h1>
      <Link href="/" className="underline underline-offset-4">
        Voltar para o início
      </Link>
    </main>
  );
}
