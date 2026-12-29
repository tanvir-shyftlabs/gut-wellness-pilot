import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Div = HTMLAttributes<HTMLDivElement>;

export const Card = ({ className, ...p }: Div) => (
  <div className={cn('rounded-lg border border-border bg-card text-card-foreground shadow-sm', className)} {...p} />
);
export const CardHeader = ({ className, ...p }: Div) => (
  <div className={cn('flex flex-col gap-1.5 p-5', className)} {...p} />
);
export const CardTitle = ({ className, ...p }: Div) => (
  <div className={cn('text-base font-semibold leading-none', className)} {...p} />
);
export const CardDescription = ({ className, ...p }: Div) => (
  <div className={cn('text-sm text-muted-foreground', className)} {...p} />
);
export const CardContent = ({ className, ...p }: Div) => <div className={cn('p-5 pt-0', className)} {...p} />;
export const CardFooter = ({ className, ...p }: Div) => (
  <div className={cn('flex items-center p-5 pt-0', className)} {...p} />
);
