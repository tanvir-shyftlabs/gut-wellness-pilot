import { createContext, useContext, useState, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const Ctx = createContext<{ value: string; set: (v: string) => void }>({ value: '', set: () => undefined });

export function Tabs({
  defaultValue,
  children,
  className,
}: {
  defaultValue: string;
  children: ReactNode;
  className?: string;
}) {
  const [value, set] = useState(defaultValue);
  return (
    <Ctx.Provider value={{ value, set }}>
      <div className={className}>{children}</div>
    </Ctx.Provider>
  );
}
export const TabsList = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('inline-flex h-10 items-center rounded-md bg-muted p-1 text-muted-foreground', className)}
    {...p}
  />
);
export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  const c = useContext(Ctx);
  return (
    <button
      onClick={() => c.set(value)}
      className={cn(
        'rounded-sm px-3 py-1.5 text-sm font-medium',
        c.value === value && 'bg-background text-foreground shadow-sm',
      )}
    >
      {children}
    </button>
  );
}
export function TabsContent({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return useContext(Ctx).value === value ? <div className={cn('mt-3', className)}>{children}</div> : null;
}
