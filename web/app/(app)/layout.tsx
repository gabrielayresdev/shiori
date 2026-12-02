import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppNav } from '@/components/app-nav';
import { SessionRefresher } from '@/components/session-refresher';
import { SignOutButton } from '@/components/sign-out-button';
import { Wordmark } from '@/components/wordmark';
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
        <div className="mx-auto flex h-14 max-w-6xl items-stretch gap-6 px-4 sm:px-6">
          <Link href="/" className="flex items-center text-[15px] text-primary">
            <Wordmark />
          </Link>
          <AppNav />
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-muted-foreground sm:inline">{user.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
