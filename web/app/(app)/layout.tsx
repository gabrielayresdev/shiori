import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SessionRefresher } from '@/components/session-refresher';
import { SignOutButton } from '@/components/sign-out-button';
import { getCurrentUser } from '@/lib/api';

// The session check must finish before rendering, so this segment blocks.
export const instant = false;

// Real session check for every app screen (proxy.ts only looks for the cookie).
export default async function AppLayout({ children }: LayoutProps<'/'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SessionRefresher />
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <Link href="/" className="font-semibold">
            Shiori
          </Link>
          <nav className="flex gap-4 text-sm text-muted-foreground">
            <Link href="/" className="hover:text-foreground">
              Candidaturas
            </Link>
            <Link href="/import" className="hover:text-foreground">
              Importar vaga
            </Link>
            <Link href="/experiments" className="hover:text-foreground">
              Experimentos
            </Link>
            <Link href="/settings" className="hover:text-foreground">
              Configurações
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{user.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-4">{children}</main>
    </div>
  );
}
