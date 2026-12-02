import { redirect } from 'next/navigation';
import { Wordmark } from '@/components/wordmark';
import { getCurrentUser } from '@/lib/api';

// The session check must finish before rendering, so this segment blocks.
export const instant = false;

// Login and signup screens: a signed-in user goes straight to the app.
export default async function AuthLayout({ children }: LayoutProps<'/'>) {
  // If the API is down, still show the form: the submit will report the error.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect('/');
  return (
    <main className="flex min-h-full flex-1 flex-col items-center px-4 pt-[18vh] pb-8">
      <Wordmark className="mb-6 text-xl" />
      <div className="w-full max-w-[360px]">{children}</div>
    </main>
  );
}
