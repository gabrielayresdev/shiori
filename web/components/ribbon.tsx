import { cn } from '@/lib/utils';

// The bookmark ribbon (shiori). Marks where you are, never decorates: only the
// active nav item and the open table row use it.
export function Ribbon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute top-0 h-3 w-2 bg-shu [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)]',
        className,
      )}
    />
  );
}
