import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Download, TriangleAlert } from 'lucide-react';
import { go } from '@/lib/router';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BackgroundGradient } from '@/components/aceternity/background-gradient';
import { GlowingEffect } from '@/components/aceternity/glowing-effect';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { BodyScene } from './three-d';
import { DietTag, Page, ScoreArc } from './shared';
import { activeDiet, bmi, bmiBand, concerns, dietPlanFor, participant, reportScores, swapsFor, topic } from '@/data';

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
const pt = (i: number, f: number) => {
  const a = (-90 + i * (360 / reportScores.length)) * (Math.PI / 180);
  return `${(C + Math.cos(a) * R * f).toFixed(1)},${(C + Math.sin(a) * R * f).toFixed(1)}`;
};

function Radar() {
  const still = useReducedMotion();
  const shape = reportScores.map((s, i) => pt(i, s.score / 100)).join(' ');
  return (
    <svg viewBox="0 0 240 240" className="mx-auto w-full max-w-72" role="img" aria-label="Six topic scores plotted on a radar chart">
      {[0.25, 0.5, 0.75, 1].map(f => (
        <polygon key={f} points={reportScores.map((_, i) => pt(i, f)).join(' ')} fill="none" className="stroke-border" strokeWidth="1" />
      ))}
      {reportScores.map((_, i) => {
        const [x, y] = pt(i, 1).split(',');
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
      {reportScores.map((s, i) => {
        const [x, y] = pt(i, 1.2).split(',');
        return (
          <text key={s.topic} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-[9px]">
            {topic(s.topic).label.split(' ')[0]}
          </text>
        );
      })}
    </svg>
  );
}

export function Report() {
  const still = useReducedMotion();
  const v = bmi(participant.heightCm, participant.weightKg);
  const band = bmiBand(v);
  const diet = activeDiet();
  const dietPlan = dietPlanFor(diet);
  const kcalMax = Math.max(...dietPlan.map(m => m.kcal));
  return (
    <Page className="max-w-6xl gap-8 px-6 py-8">
      <header className="grid gap-6 rounded-3xl bg-muted/60 p-6 @3xl:grid-cols-[1fr_auto_auto] @3xl:items-center @3xl:p-8">
        <div className="flex flex-col gap-3">
          <h1 className="text-balance text-3xl font-semibold @3xl:text-5xl">Aarav, your gut needs earlier dinners and more variety</h1>
          <p className="max-w-[60ch] text-muted-foreground">
            Meal timing and stress pull your score down most; sleep and hydration are doing well. BMI {v.toFixed(1)} sits in the{' '}
            <Tooltip content="Indian cut-offs treat 23 to 24.9 as a watch zone. BMI ignores muscle and body shape, so it is only one signal.">
              <span className="font-medium text-foreground underline decoration-dotted underline-offset-4">{band.name.toLowerCase()}</span>
            </Tooltip>.
          </p>
        </div>
        <ScoreArc score={58} label="Overall, out of 100" />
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
        This report cannot diagnose or treat anything. If symptoms are severe, last more than two weeks or include blood, pain or weight loss you cannot explain, see a doctor.
      </Alert>

      <div className="grid gap-6 @5xl:grid-cols-[1fr_20rem]">
        <Tabs defaultValue="overview">
          <TabsList className="w-full justify-start overflow-x-auto @3xl:w-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="diet">Diet plan</TabsTrigger>
            <TabsTrigger value="lifestyle">Lifestyle</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="flex flex-col gap-8">
            <div className="grid gap-6 @3xl:grid-cols-[1fr_18rem] @3xl:items-center">
              <ul className="flex flex-col gap-4">
                {reportScores.map((s, i) => {
                  const t = topic(s.topic);
                  return (
                    <li key={s.topic} className="flex items-center gap-4">
                      <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', t.tone)}><t.icon className="size-5" /></span>
                      <div className="flex-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{t.label}</span>
                          <span className="tabular-nums text-muted-foreground">{s.score}/100</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                          <motion.div
                            className="h-full rounded-full bg-primary"
                            initial={{ width: still ? `${s.score}%` : 0 }}
                            whileInView={{ width: `${s.score}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.9, delay: 0.08 * i, ease }}
                          />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Radar />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Things to look at first</h2>
              <ul className="mt-4 grid gap-4 @3xl:grid-cols-3">
                {concerns.map((c, i) => {
                  const t = topic(c.topic);
                  return (
                    <li key={c.title} className="relative rounded-2xl border border-border bg-card p-5">
                      <GlowingEffect disabled={false} glow spread={30} proximity={48} inactiveZone={0.01} borderWidth={2} />
                      <Reveal delay={i * 0.1} className="flex flex-col gap-2">
                        <span className={cn('grid size-9 place-items-center rounded-full', t.tone)}><t.icon className="size-4" /></span>
                        <h3 className="font-medium">{c.title}</h3>
                        <p className="text-sm text-muted-foreground">{c.body}</p>
                      </Reveal>
                    </li>
                  );
                })}
              </ul>
            </div>
          </TabsContent>

          <TabsContent value="diet" className="flex flex-col gap-8">
            <div className="flex flex-col items-start gap-3">
              <DietTag diet={diet} />
              <p className="max-w-[65ch] text-sm text-muted-foreground">
                {diet === 'Vegetarian'
                  ? 'A vegetarian day of about 1,500 kcal, built from foods in any Indian kitchen. Swap freely within each meal.'
                  : 'A day of about 1,500 kcal with eggs, chicken and fish cooked lightly, built from foods in any Indian kitchen. Swap freely within each meal.'}
              </p>
            </div>
            <ol className="relative flex flex-col gap-1 before:absolute before:bottom-3 before:left-[4.9rem] before:top-3 before:w-px before:bg-border">
              {dietPlan.map((m, i) => (
                <Reveal key={m.time} delay={i * 0.05}>
                  <li className="grid grid-cols-[4.5rem_1rem_1fr] items-start gap-3 py-3 text-sm">
                    <span className="pt-0.5 tabular-nums text-muted-foreground">{m.time}</span>
                    <span className="relative mt-1.5 size-2.5 justify-self-center rounded-full bg-primary ring-4 ring-background" />
                    <span>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="font-medium">{m.name}</span>
                        <span className="tabular-nums text-muted-foreground">{m.kcal} kcal</span>
                      </span>
                      <span className="flex items-start gap-2 text-muted-foreground">
                        {m.nonVeg && <span aria-label="Non-vegetarian" className="mt-1 grid size-3.5 shrink-0 place-items-center rounded-sm border border-destructive"><span className="size-1.5 rounded-full bg-destructive" /></span>}
                        {m.items}
                      </span>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                        <motion.span
                          className="block h-full rounded-full bg-chart-5"
                          initial={{ width: still ? `${(m.kcal / kcalMax) * 100}%` : 0 }}
                          whileInView={{ width: `${(m.kcal / kcalMax) * 100}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.8, ease }}
                        />
                      </span>
                    </span>
                  </li>
                </Reveal>
              ))}
            </ol>
            <Reveal>
              <h2 className="text-xl font-semibold">Easy swaps</h2>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {swapsFor(diet).map(s => (
                  <li key={s.from}><span className="text-muted-foreground line-through">{s.from}</span> becomes <span className="font-medium">{s.to}</span></li>
                ))}
              </ul>
            </Reveal>
          </TabsContent>

          <TabsContent value="lifestyle" className="flex flex-col gap-5">
            {[
              ['Eat dinner by 8 pm', 'Leave 3 hours before bed. Start by moving it 30 minutes earlier each week.', 'meals'],
              ['Walk for 10 minutes after lunch and dinner', 'Gentle walking helps food move along and lowers bloating.', 'activity'],
              ['Take a real lunch break', 'Sit down, chew slowly, put the phone away for 10 minutes.', 'stress'],
              ['Sip water through the day', 'Aim for about 2 litres, more in summer. Start with a glass on waking.', 'hydration'],
            ].map(([t, d, k], i) => {
              const tp = topic(k);
              return (
                <Reveal key={t} delay={i * 0.06} className="flex gap-3">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', tp.tone)}><tp.icon className="size-4" /></span>
                  <div><h3 className="font-medium">{t}</h3><p className="max-w-[60ch] text-sm text-muted-foreground">{d}</p></div>
                </Reveal>
              );
            })}
            <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              Ongoing bloating after changing your diet for 2 weeks is a good reason to talk to a doctor.
            </p>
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
