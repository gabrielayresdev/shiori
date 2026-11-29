import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/api';

// The session check must finish before rendering, so this segment blocks.
export const instant = false;

// Login and signup screens: a signed-in user goes straight to the app.
export default async function AuthLayout({ children }: LayoutProps<'/'>) {
  // If the API is down, still show the form: the submit will report the error.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect('/');
  return <main className="flex min-h-full flex-1 items-center justify-center p-4">{children}</main>;
}
