import { motion, useReducedMotion } from 'motion/react';
import { Check, Hourglass } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { GlowingEffect } from '@/components/aceternity/glowing-effect';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { CountUp, Page } from './shared';
import { dailySessions, funnel, gates, metrics } from '@/data';

const ease = [0.16, 1, 0.3, 1] as const;

// Parse the sample value into something CountUp can animate: "81%", "38 s", "2.4%", "4.2 / 5".
function parse(v: string) {
  const m = v.match(/^([\d.]+)(.*)$/)!;
  return { n: Number(m[1]), dec: m[1].includes('.') ? 1 : 0, rest: m[2] };
}

export function Study() {
  const still = useReducedMotion();
  const open = gates.filter(g => !g.done).length;
  const peak = Math.max(...dailySessions);
  return (
    <Page className="max-w-6xl gap-6 px-6 py-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold @3xl:text-4xl">Pilot health: 42 sessions, {open} gates still open</h1>
        <p className="max-w-[65ch] text-muted-foreground">
          Counts only. No answers, BMI or reports are stored, so none can appear here. Figures are sample data.
        </p>
      </header>

      <section className="grid gap-4 @3xl:grid-cols-2 @5xl:grid-cols-4">
        {metrics.map((m, i) => {
          const p = parse(m.value);
          return (
            <motion.div
              key={m.name}
              initial={still ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08, duration: 0.5, ease }}
              className="relative rounded-xl"
            >
              <GlowingEffect disabled={false} glow spread={30} proximity={48} inactiveZone={0.01} borderWidth={2} />
              <Card className="h-full">
                <CardContent className="flex flex-col gap-1 pt-5">
                  <Tooltip content={m.def}>
                    <span className="text-sm text-muted-foreground underline decoration-dotted underline-offset-4">{m.name}</span>
                  </Tooltip>
                  <span className="font-display text-4xl font-semibold">
                    <CountUp to={p.n} decimals={p.dec} />{p.rest}
                  </span>
                  <span className="text-xs text-muted-foreground">{m.detail}</span>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </section>

      <div className="grid gap-6 @5xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Sessions started, last 14 days</CardTitle></CardHeader>
          <CardContent>
            <div className="flex h-36 items-end gap-1.5" role="img" aria-label={`Sessions per day, peak ${peak}`}>
              {dailySessions.map((n, i) => (
                <div key={i} className="flex h-full flex-1 flex-col justify-end">
                  <motion.div
                    className="w-full rounded-t-md bg-chart-2"
                    initial={{ height: still ? `${(n / peak) * 100}%` : 0 }}
                    animate={{ height: `${(n / peak) * 100}%` }}
                    transition={{ delay: 0.3 + i * 0.04, duration: 0.7, ease }}
                  />
                </div>
              ))}
            </div>
            <p className="pt-3 text-xs text-muted-foreground">Busiest day: {peak} sessions, after a message to a friends group.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Where people stop</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {funnel.map((f, i) => (
              <div key={f.step} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-3 text-sm">
                <span>{f.step}</span>
                <div className="h-3 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full bg-primary"
                    initial={{ width: still ? `${(f.n / funnel[0].n) * 100}%` : 0 }}
                    animate={{ width: `${(f.n / funnel[0].n) * 100}%` }}
                    transition={{ delay: 0.3 + i * 0.1, duration: 0.8, ease }}
                  />
                </div>
                <span className="text-right tabular-nums text-muted-foreground">{f.n}</span>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">Biggest drop: 5 people left during the questions.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Gates before real users</CardTitle></CardHeader>
        <CardContent>
          <ul className="grid gap-x-8 divide-y divide-border @5xl:grid-cols-2 @5xl:divide-y-0">
            {gates.map((g, i) => (
              <motion.li
                key={g.name}
                initial={still ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + i * 0.07, duration: 0.45, ease }}
                className="flex items-start gap-3 py-3 text-sm"
              >
                <span className={g.done ? 'text-success' : 'text-warning'}>{g.done ? <Check className="size-5" /> : <Hourglass className="size-5" />}</span>
                <div className="flex-1">
                  <div className="font-medium">{g.name}</div>
                  <div className="text-muted-foreground">{g.note}</div>
                  <div className="text-xs text-muted-foreground">{g.owner}</div>
                </div>
                <Badge variant={g.done ? 'success' : 'warning'}>{g.done ? 'Done' : 'Pending'}</Badge>
              </motion.li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Page>
  );
}
