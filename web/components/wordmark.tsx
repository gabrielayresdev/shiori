import { cn } from '@/lib/utils';

// 栞 only appears here, in Noto Serif JP.
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline gap-1.5 font-semibold', className)}>
      <span aria-hidden className="font-wordmark text-[1.15em] font-medium text-shu">
        栞
      </span>
      Shiori
    </span>
  );
}
