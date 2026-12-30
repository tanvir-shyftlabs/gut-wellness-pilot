import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Database, Hourglass, RotateCw, ShieldAlert, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CountUp, Page } from './shared';
import { feedbackQs } from '@/data';
import { fetchStudyMetrics, StudyMetricsError, type Ratio, type StudyMetrics } from '@/lib/study-metrics';

const ease = [0.16, 1, 0.3, 1] as const;
const PERIODS = [7, 30, 90] as const;
const BUCKETS = [
  ['lt5s', '< 5 s'], ['s5_10', '5–10 s'], ['s10_20', '10–20 s'], ['s20_40', '20–40 s'], ['gt40s', '> 40 s'],
] as const;

// AI-Pilot [AAP-835]: load state for the metrics fetch
type State = { status: 'loading' } | { status: 'error'; code: number } | { status: 'ready'; data: StudyMetrics };

const pct = (r: Ratio) => (r.denominator === 0 ? '—' : `${Math.round((r.numerator / r.denominator) * 100)}%`);
const sum = (rows: StudyMetrics['days'], f: 'started' | 'consented' | 'completed' | 'pdf_downloaded' | 'cap_hits_global' | 'cap_hits_session' | 'cap_hits_ip') =>
  rows.reduce((n, r) => n + r[f], 0);
const isEmpty = (d: StudyMetrics) =>
  d.days.length === 0 || d.days.every(r => !r.started && !r.consented && !r.completed && !r.reports_ok && !r.reports_failed);

// AI-Pilot [AAP-835]: bar rows with a visible number beside each bar
function Bars({ items, label, still }: { items: { label: string; n: number }[]; label: string; still: boolean | null }) {
  const peak = Math.max(1, ...items.map(i => i.n));
  return (
    <div className="flex flex-col gap-2" role="img" aria-label={label}>
      {items.map((it, i) => (
        <div key={it.label} className="grid grid-cols-[5rem_1fr_2.5rem] items-center gap-3 text-sm">
          <span>{it.label}</span>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <motion.div
              className="h-full rounded-full bg-primary"
              initial={{ width: still ? `${(it.n / peak) * 100}%` : 0 }}
              animate={{ width: `${(it.n / peak) * 100}%` }}
              transition={{ delay: 0.2 + i * 0.05, duration: 0.7, ease }}
            />
          </div>
          <span className="text-right tabular-nums">{it.n}</span>
        </div>
      ))}
    </div>
  );
}

function Stat({ name, to, text, detail, i, still }: { name: string; to?: number; text?: string; detail: string; i: number; still: boolean | null }) {
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.08, duration: 0.5, ease }}
    >
      <Card className="h-full">
        <CardContent className="flex flex-col gap-1 pt-5">
          <span className="text-sm text-muted-foreground">{name}</span>
          <span className="font-display text-4xl font-semibold tabular-nums">{to === undefined ? text : <CountUp to={to} />}</span>
          <span className="text-xs text-muted-foreground">{detail}</span>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function GatesTable({ gates }: { gates: StudyMetrics['gates'] }) {
  return (
    <Card>
      <CardHeader><CardTitle>Gates before real users</CardTitle></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Gate</TableHead><TableHead>Status</TableHead><TableHead>Approver</TableHead><TableHead>Date</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {gates.map(g => {
              const done = g.status === 'approved';
              return (
                <TableRow key={g.id}>
                  <TableCell className="font-medium">{g.name}</TableCell>
                  <TableCell>
                    <Badge variant={done ? 'success' : 'warning'} className="gap-1">
                      {done ? <Check className="size-4" aria-hidden /> : <Hourglass className="size-4" aria-hidden />}
                      {done ? 'Done' : 'Pending'}
                    </Badge>
                  </TableCell>
                  <TableCell>{g.approver || '—'}</TableCell>
                  <TableCell className="tabular-nums">{g.approvedOn || '—'}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Ratings({ ratings, still }: { ratings: StudyMetrics['ratings']; still: boolean | null }) {
  return (
    <Card>
      <CardHeader><CardTitle>Ratings</CardTitle></CardHeader>
      <CardContent className="grid gap-6 @3xl:grid-cols-2">
        {feedbackQs.map(q => {
          const r = ratings[q.id as keyof StudyMetrics['ratings']];
          return (
            <div key={q.id} className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">{q.q}</h3>
              {!r || r.suppressed ? (
                <p className="text-sm text-muted-foreground">fewer than 5 responses</p>
              ) : (
                <Bars
                  still={still}
                  label={`${q.q} ratings 1 to 5`}
                  items={(['1', '2', '3', '4', '5'] as const).map(k => ({ label: `${k} of 5`, n: r.distribution[k] }))}
                />
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function Dashboard({ d, still }: { d: StudyMetrics; still: boolean | null }) {
  const caps = { g: sum(d.days, 'cap_hits_global'), s: sum(d.days, 'cap_hits_session'), i: sum(d.days, 'cap_hits_ip') };
  const hist = BUCKETS.map(([k, label]) => ({ label, n: d.reportDurationBuckets[k] }));
  const histTotal = hist.reduce((n, h) => n + h.n, 0);
  const daily = d.days.map(r => ({ label: r.day.slice(5), n: r.started }));
  const peak = Math.max(0, ...d.days.map(r => r.started));
  const steps = [
    { label: 'Started', n: sum(d.days, 'started') }, { label: 'Consented', n: sum(d.days, 'consented') },
    { label: 'Completed', n: sum(d.days, 'completed') }, { label: 'PDF saved', n: sum(d.days, 'pdf_downloaded') },
  ];
  return (
    <>
      <section className="grid gap-4 @3xl:grid-cols-2 @5xl:grid-cols-4">
        <Stat i={0} still={still} name="Assessment completion" text={`${d.completionRate.numerator} of ${d.completionRate.denominator}`} detail={`${pct(d.completionRate)} of consented sessions reached the report`} />
        <Stat i={1} still={still} name="Error rate" text={`${d.errorRate.numerator} of ${d.errorRate.denominator}`} detail={`${pct(d.errorRate)} of reports failed`} />
        <Stat i={2} still={still} name="Cap hits" to={caps.g + caps.s + caps.i} detail={`Global ${caps.g} · session ${caps.s} · IP ${caps.i}`} />
        <Stat i={3} still={still} name="Consent accepted" to={d.consent.accepted} detail={`${d.consent.withdrawn} withdrawn`} />
      </section>

      <div className="grid gap-6 @5xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Report generation time</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Bars still={still} items={hist} label={`Reports by generation time, ${histTotal} in total`} />
            <Table aria-label="Report generation time counts">
              <TableHeader><TableRow><TableHead>Time</TableHead><TableHead className="text-right">Reports</TableHead></TableRow></TableHeader>
              <TableBody>
                {hist.map(h => (
                  <TableRow key={h.label}><TableCell>{h.label}</TableCell><TableCell className="text-right tabular-nums">{h.n}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sessions started per day</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex h-36 items-end gap-1" role="img" aria-label={`Sessions per day, peak ${peak}`}>
              {d.days.map((r, i) => (
                <div key={r.day} className="flex h-full flex-1 flex-col justify-end">
                  <motion.div
                    className="w-full rounded-t-md bg-chart-2"
                    initial={{ height: still ? `${(r.started / Math.max(1, peak)) * 100}%` : 0 }}
                    animate={{ height: `${(r.started / Math.max(1, peak)) * 100}%` }}
                    transition={{ delay: 0.3 + i * 0.02, duration: 0.7, ease }}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Busiest day: {peak} sessions.</p>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Daily counts</summary>
              <Table aria-label="Daily counts">
                <TableHeader><TableRow><TableHead>Day</TableHead><TableHead className="text-right">Sessions started</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.days.map((r, i) => (
                    <TableRow key={r.day}><TableCell>{r.day}</TableCell><TableCell className="text-right tabular-nums">{daily[i].n}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </details>
          </CardContent>
        </Card>

        <Card className="@5xl:col-span-2">
          <CardHeader><CardTitle>Where people stop</CardTitle></CardHeader>
          <CardContent><Bars still={still} items={steps} label="Sessions by step reached" /></CardContent>
        </Card>
      </div>

      <Ratings ratings={d.ratings} still={still} />
    </>
  );
}

export function Study() {
  const still = useReducedMotion();
  const [days, setDays] = useState<number>(30);
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });

  // AI-Pilot [AAP-835]: fetch per period; abort so a stale response never overwrites the latest
  useEffect(() => {
    const ctl = new AbortController();
    fetchStudyMetrics(days, ctl.signal).then(
      data => { if (!ctl.signal.aborted) setState({ status: 'ready', data }); },
      e => { if (!ctl.signal.aborted) setState({ status: 'error', code: e instanceof StudyMetricsError ? e.status : 0 }); },
    );
    return () => ctl.abort();
  }, [days, tries]);
  const reload = useCallback(() => setState({ status: 'loading' }), []);
  const retry = useCallback(() => { reload(); setTries(t => t + 1); }, [reload]);

  const ready = state.status === 'ready' ? state.data : null;
  const open = ready ? ready.gates.filter(g => g.status !== 'approved').length : 0;
  const total = ready ? sum(ready.days, 'started') : 0;

  return (
    <Page className="max-w-6xl gap-6 px-6 py-8">
      <header className="flex flex-col gap-4 @3xl:flex-row @3xl:items-start @3xl:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold @3xl:text-4xl">Pilot health</h1>
            <Badge variant="warning" className="gap-1"><ShieldAlert className="size-4" aria-hidden />unauthenticated pilot data</Badge>
          </div>
          <p className="max-w-[65ch] text-muted-foreground">
            {ready ? `${total} sessions in the last ${days} days · ${open} gates open. ` : ''}
            Counts only. No answers, BMI or reports are stored, so none can appear here.
          </p>
        </div>
        <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
          {PERIODS.map(p => (
            <Button key={p} variant={days === p ? 'default' : 'outline'} aria-pressed={days === p} className="min-h-10" onClick={() => { reload(); setDays(p); }}>
              Last {p} days
            </Button>
          ))}
        </div>
      </header>

      {state.status === 'loading' && <p role="status" className="py-8 text-muted-foreground">Loading pilot data…</p>}

      {state.status === 'error' && (
        <Card role="alert">
          <CardContent className="flex flex-col items-start gap-3 pt-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><TriangleAlert className="size-5" aria-hidden />Can&apos;t load pilot data</h2>
            <p className="max-w-[65ch] text-sm">
              Access to this page goes through IAP and the study-authorized group. Ask a study admin to add you, then retry.
              {state.code === 0 ? ' Check your connection as well.' : ''}
            </p>
            <Button variant="outline" onClick={retry}><RotateCw aria-hidden />Retry</Button>
          </CardContent>
        </Card>
      )}

      {ready && isEmpty(ready) && (
        <Card>
          <CardContent className="flex flex-col items-start gap-2 pt-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><Database className="size-5" aria-hidden />No pilot data yet</h2>
            <p className="text-sm text-muted-foreground">Counts appear here once people start the assessment.</p>
          </CardContent>
        </Card>
      )}

      {ready && !isEmpty(ready) && <Dashboard d={ready} still={still} />}
      {ready && <GatesTable gates={ready.gates} />}
    </Page>
  );
}
