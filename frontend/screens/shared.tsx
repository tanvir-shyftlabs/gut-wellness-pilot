import { useEffect, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { cn } from '@/lib/utils';

const ease = [0.16, 1, 0.3, 1] as const;

/** Every screen enters the same way, so the journey feels like one surface. */
// AI-Pilot [AAP-832]: optional busy flag exposed as aria-busy on the screen container
export function Page({ className, children, busy }: { className?: string; children: ReactNode; busy?: boolean }) {
  const still = useReducedMotion();
  return (
    <motion.main
      initial={still ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.5, ease }}
      className={cn('mx-auto flex min-h-full w-full flex-col', className)}
      aria-busy={busy || undefined}
    >
      {children}
    </motion.main>
  );
}

/** Indian veg / non-veg mark with the chosen preference, shown on the plan and in the PDF. */
export function DietTag({ diet, className }: { diet: 'Vegetarian' | 'Non-vegetarian'; className?: string }) {
  const veg = diet === 'Vegetarian';
  return (
    <span className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium', veg ? 'border-success/40 bg-success/10 text-success' : 'border-destructive/40 bg-destructive/10 text-destructive', className)}>
      <span className="grid size-4 place-items-center rounded-sm border-2 border-current"><span className="size-1.5 rounded-full bg-current" /></span>
      {diet} plan
    </span>
  );
}

const steps = ['Consent', 'About you', 'Questions', 'Report'];

/** Four-part journey bar shared by every step of the phone flow. `fill` is how far through the current step. */
export function StepBar({ step, fill = 0.5 }: { step: number; fill?: number }) {
  return (
    <ol className="flex gap-2" aria-label={`Step ${step + 1} of ${steps.length}: ${steps[step]}`}>
      {steps.map((s, i) => (
        <li key={s} className="flex-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <motion.div
              className="h-full rounded-full bg-primary"
              initial={{ width: i < step ? '100%' : '0%' }}
              animate={{ width: i < step ? '100%' : i === step ? `${fill * 100}%` : '0%' }}
              transition={{ duration: 0.7, ease }}
            />
          </div>
          <span className={cn('mt-1.5 block text-xs', i === step ? 'font-medium text-foreground' : 'text-muted-foreground')}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

export function CountUp({ to, decimals = 0, suffix = '' }: { to: number; decimals?: number; suffix?: string }) {
  const still = useReducedMotion();
  const mv = useMotionValue(still ? to : 0);
  const text = useTransform(mv, v => v.toFixed(decimals) + suffix);
  useEffect(() => {
    if (still) {
      mv.set(to);
      return;
    }
    const c = animate(mv, to, { duration: 1.4, ease });
    return () => c.stop();
  }, [to, still, mv]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

/** Half-circle gauge that draws itself and counts up. */
export function ScoreArc({ score, label }: { score: number; label: string }) {
  const still = useReducedMotion();
  return (
    <div className="relative w-56">
      <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={`${label}: ${score} out of 100`}>
        <path d="M10 100 A90 90 0 0 1 190 100" fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-muted" />
        <motion.path
          d="M10 100 A90 90 0 0 1 190 100"
          fill="none"
          strokeWidth="14"
          strokeLinecap="round"
          className="stroke-primary"
          initial={{ pathLength: still ? score / 100 : 0 }}
          animate={{ pathLength: score / 100 }}
          transition={{ duration: still ? 0 : 1.6, delay: 0.2, ease }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <span className="font-display text-5xl font-semibold leading-none">
          <CountUp to={score} />
        </span>
        <span className="mt-1 text-xs text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
