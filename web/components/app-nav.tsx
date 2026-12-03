'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ribbon } from '@/components/ribbon';
import { cn } from '@/lib/utils';

const ITEMS = [
  { href: '/', label: 'Candidaturas' },
  { href: '/import', label: 'Importar vaga' },
  { href: '/experiments', label: 'Experimentos' },
  { href: '/settings', label: 'Configurações' },
] as const;

function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="flex h-full gap-1 overflow-x-auto">
      {ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex items-center px-2.5 whitespace-nowrap transition-colors',
              active
                ? 'font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active && <Ribbon className="left-2.5" />}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
