import { useEffect, useRef, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertCircle, Download, TriangleAlert } from 'lucide-react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import { useSession } from '@/lib/session';
import { bmi } from '@/lib/bmi';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BackgroundGradient } from '@/components/aceternity/background-gradient';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { BodyScene } from './three-d';
import { DietTag, Page } from './shared';
import { bmiBand, topics } from '@/data';
// AI-Pilot [AAP-852]: score labels shared with the PDF
import { concernLevel, concernShare } from '@/lib/scoreLabels';

const ease = [0.16, 1, 0.3, 1] as const;

/** Reveals its children once, when they scroll into view. */
function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const still = useReducedMotion();
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={{ duration: 0.6, delay, ease }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

const C = 120;
const R = 88;
type Point = { id: string; label: string; share: number };
const pt = (n: number, i: number, f: number) => {
  const a = (-90 + i * (360 / n)) * (Math.PI / 180);
  return `${(C + Math.cos(a) * R * f).toFixed(1)},${(C + Math.sin(a) * R * f).toFixed(1)}`;
};

// AI-Pilot [AAP-836]: radar plots the concern share per topic it is given
function Radar({ points }: { points: Point[] }) {
  const still = useReducedMotion();
  const n = points.length;
  const shape = points.map((p, i) => pt(n, i, p.share)).join(' ');
  return (
    <svg viewBox="0 0 240 240" className="mx-auto w-full max-w-72" role="img" aria-label="Concern level for each topic plotted on a radar chart">
      {[0.25, 0.5, 0.75, 1].map(f => (
        <polygon key={f} points={points.map((_, i) => pt(n, i, f)).join(' ')} fill="none" className="stroke-border" strokeWidth="1" />
      ))}
      {points.map((_, i) => {
        const [x, y] = pt(n, i, 1).split(',');
        return <line key={i} x1={C} y1={C} x2={x} y2={y} className="stroke-border" strokeWidth="1" />;
      })}
      <motion.polygon
        points={shape}
        strokeWidth="2.5"
        strokeLinejoin="round"
        className="fill-primary/20 stroke-primary"
        style={{ transformBox: 'view-box', transformOrigin: '50% 50%' }}
        initial={still ? false : { scale: 0, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1, ease }}
      />
      {points.map((p, i) => {
        const [x, y] = pt(n, i, 1.2).split(',');
        return (
          <text key={p.id} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-[9px]">
            {p.label.split(' ')[0]}
          </text>
        );
      })}
    </svg>
  );
}

export function Report() {
  const still = useReducedMotion();
  // AI-Pilot [AAP-836]: report comes only from the in-memory session; none means back to welcome
  const { report, diet, basics } = useSession();
  const empty = !report || !diet;
  const tracked = useRef(false);
  useEffect(() => {
    if (empty) go('welcome');
    else if (!tracked.current) {
      tracked.current = true;
      track('completed');
    }
  }, [empty]);
  if (empty) return null;

  const v = basics.heightCm != null && basics.weightKg != null ? bmi(basics.heightCm, basics.weightKg) : null;
  const band = v != null ? bmiBand(v) : null;
  const points: Point[] = topics
    .filter(t => typeof report.scores[t.id] === 'number')
    .map(t => ({ id: t.id, label: t.label, share: concernShare(report.scores[t.id]) }));
  return (
    <Page className="max-w-6xl gap-8 px-6 py-8">
      <header className="grid gap-6 rounded-3xl bg-muted/60 p-6 @3xl:grid-cols-[1fr_auto] @3xl:items-center @3xl:p-8">
        <div className="flex flex-col gap-3">
          <h1 className="text-balance text-3xl font-semibold @3xl:text-5xl">Your gut wellness report</h1>
          {v != null && band && (
            <p className="max-w-[60ch] text-muted-foreground">
              Your BMI of {v.toFixed(1)} sits in the{' '}
              <Tooltip content="Indian cut-offs treat 23 to 24.9 as a watch zone. BMI ignores muscle and body shape, so it is only one signal.">
                <span className="font-medium text-foreground underline decoration-dotted underline-offset-4">{band.name.toLowerCase()}</span>
              </Tooltip>.
            </p>
          )}
        </div>
        <motion.div
          initial={still ? false : { opacity: 0, scale: 0.9, rotateY: 30 }}
          animate={{ opacity: 1, scale: 1, rotateY: 0 }}
          transition={{ duration: 1, ease }}
          className="hidden w-48 @3xl:block"
        >
          <BodyScene />
        </motion.div>
      </header>

      <Alert title="Wellness guidance, not medical advice" className="bg-muted">
        {report.disclaimer}
      </Alert>

      <div className="grid gap-6 @5xl:grid-cols-[1fr_20rem]">
        <Tabs defaultValue="overview">
          <TabsList className="w-full justify-start overflow-x-auto @3xl:w-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="diet">Diet plan</TabsTrigger>
            <TabsTrigger value="lifestyle">Lifestyle</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="flex flex-col gap-8">
            {report.redFlags.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
                {report.redFlags.map(f => (
                  <p key={f.id} className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
                    {f.text}
                  </p>
                ))}
              </div>
            )}
            <div className="grid gap-6 @3xl:grid-cols-[1fr_18rem] @3xl:items-center">
              <div>
                <h2 className="sr-only">Scores by topic</h2>
                <ul className="flex flex-col gap-4">
                  {topics.filter(t => typeof report.scores[t.id] === 'number').map((t, i) => {
                    const score = report.scores[t.id];
                    const width = `${concernShare(score) * 100}%`;
                    return (
                      <li key={t.id} className="flex items-center gap-4">
                        <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', t.tone)}><t.icon className="size-5" aria-hidden /></span>
                        <div className="flex-1">
                          <div className="flex justify-between gap-3 text-sm">
                            <span className="font-medium">{t.label}</span>
                            <span className="text-muted-foreground">{concernLevel(score)}</span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                            <motion.div
                              className="h-full rounded-full bg-primary"
                              initial={{ width: still ? width : 0 }}
                              whileInView={{ width }}
                              viewport={{ once: true }}
                              transition={{ duration: 0.9, delay: 0.08 * i, ease }}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <Radar points={points} />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Things to look at first</h2>
              <ul className="mt-4 flex flex-col divide-y divide-border">
                {report.concerns.map((c, i) => (
                  <li key={i}>
                    <Reveal delay={i * 0.1} className="flex items-start gap-3 py-3 text-sm">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-chart-1" aria-hidden />
                      {c}
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          </TabsContent>

          <TabsContent value="diet" className="flex flex-col gap-8">
            <div className="flex flex-col items-start gap-3">
              <h2 className="text-xl font-semibold">Diet plan</h2>
              <DietTag diet={diet} />
              <p className="max-w-[65ch] text-sm text-muted-foreground">{report.dietPlan.label}</p>
            </div>
            {/* AI-Pilot [AAP-853]: one section per day, h3 day heading, h4 meal names; days revealed with a capped stagger */}
            <ol className="flex flex-col gap-8">
              {report.dietPlan.days.map((d, i) => (
                <li key={d.day}>
                  <Reveal delay={Math.min(i * 0.05, 0.3)}>
                    <section aria-labelledby={`diet-day-${d.day}`} className="flex flex-col gap-1">
                      <h3 id={`diet-day-${d.day}`} className="font-display text-lg font-semibold">Day {d.day}</h3>
                      <ol className="flex flex-col divide-y divide-border">
                        {d.meals.map((m, j) => (
                          <li key={j} className="flex flex-col gap-1 py-3 text-sm">
                            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                              <h4 className="font-medium">{m.name}</h4>
                              {m.nonVeg && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-destructive">
                                  <span aria-hidden className="grid size-3.5 shrink-0 place-items-center rounded-sm border border-destructive"><span className="size-1.5 rounded-full bg-destructive" /></span>
                                  Non-vegetarian
                                </span>
                              )}
                            </div>
                            <p className="max-w-[65ch] break-words text-muted-foreground">{m.items.join(', ')}</p>
                          </li>
                        ))}
                      </ol>
                    </section>
                  </Reveal>
                </li>
              ))}
            </ol>
          </TabsContent>

          <TabsContent value="lifestyle" className="flex flex-col gap-5">
            <h2 className="text-xl font-semibold">Lifestyle</h2>
            <ul className="flex flex-col divide-y divide-border">
              {report.lifestyle.map((l, i) => (
                <li key={i}>
                  <Reveal delay={i * 0.06} className="max-w-[60ch] py-3 text-sm">{l}</Reveal>
                </li>
              ))}
            </ul>
            {report.consultText && (
              <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div>
                  <h2 className="font-semibold">When to see a doctor</h2>
                  <p className="text-muted-foreground">{report.consultText}</p>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <aside className="@5xl:sticky @5xl:top-6 @5xl:self-start">
          <BackgroundGradient className="flex flex-col gap-4 rounded-[22px] bg-card p-6">
            <h2 className="text-xl font-semibold">Your PDF report</h2>
            <p className="text-sm text-muted-foreground">4 pages with your scores, {diet.toLowerCase()} diet plan and the safety notes. Save it now: we cannot show it again.</p>
            <DietTag diet={diet} className="self-start" />
            <Button size="lg" onClick={() => go('download')}><Download /> Download PDF</Button>
            <Badge>Erased after you leave</Badge>
          </BackgroundGradient>
        </aside>
      </div>
    </Page>
  );
}
