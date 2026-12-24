import { entityColor, entityInitials } from '../lib/overview-insights';
import { cn } from '../lib/utils';

/** Avatar próprio (iniciais + cor estável) para instituições, categorias e serviços. */
export default function EntityAvatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const color = entityColor(name);
  const sizes = {
    sm: 'h-8 w-8 text-[10px] rounded-lg',
    md: 'h-10 w-10 text-xs rounded-xl',
    lg: 'h-12 w-12 text-sm rounded-2xl',
  } as const;
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center font-bold text-white', sizes[size], className)}
      style={{ backgroundColor: color }}
    >
      {entityInitials(name)}
    </span>
  );
}

export function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h3 className={cn('text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground', className)}>
      {children}
    </h3>
  );
}

export function CardSkeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('animate-pulse space-y-3', className)} aria-hidden>
      <div className="h-4 w-1/3 rounded bg-muted" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-10 w-10 shrink-0 rounded-xl bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/3 rounded bg-muted" />
            <div className="h-3 w-1/3 rounded bg-muted" />
          </div>
          <div className="h-4 w-16 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
