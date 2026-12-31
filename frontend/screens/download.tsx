import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, FileText, Loader2, RotateCw, ShieldCheck } from 'lucide-react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import { useSession } from '@/lib/session';
import { getConfig, type PilotConfig } from '@/lib/consent';
import type * as PdfModule from '@/lib/pdf';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/misc';
import { scoredTopics } from '@/lib/scoreLabels';
import { DietTag, Page } from './shared';

// AI-Pilot [AAP-841]: real build state; config loads once on mount so build and save make no request
type Phase = 'loading' | 'ready' | 'error' | 'saving' | 'done';
const status: Record<Phase, string> = {
  loading: 'Preparing your PDF…',
  ready: 'Ready to save. It is built on your device and never uploaded.',
  error: '',
  saving: 'Saving…',
  done: 'Saved to your device',
};

export function Download() {
  const still = useReducedMotion();
  const { report, diet, consentReceiptId, reset } = useSession();
  const empty = !report || !diet;
  const [phase, setPhase] = useState<Phase>('loading');
  const [config, setConfig] = useState<PilotConfig | null>(null);
  const [pdf, setPdf] = useState<typeof PdfModule | null>(null);
  const [sizeKb, setSizeKb] = useState<number | null>(null);
  const inFlight = useRef(false);

  // AI-Pilot [AAP-841]: lazy builder chunk plus config; a retry refetches only what failed
  const loaded = useRef<{ c?: PilotConfig; m?: typeof PdfModule }>({});
  const load = useCallback(() => {
    Promise.all([loaded.current.c ?? getConfig(), loaded.current.m ?? import('@/lib/pdf')]).then(
      ([c, m]) => { loaded.current = { c, m }; setConfig(c); setPdf(m); setPhase('ready'); },
      () => setPhase('error'),
    );
  }, []);

  useEffect(() => {
    if (empty) go('welcome');
    else load();
  }, [empty, load]);
  const retry = () => { setPhase('loading'); load(); };
  // AI-Pilot [AAP-844]: clear the whole session before returning to welcome
  const finish = () => { reset(); go('welcome'); };
  if (empty) return null;

  const done = phase === 'done';
  const receipt = consentReceiptId ?? (config?.synthetic ? 'Synthetic session — no receipt' : '');
  const summaryId = 'pdf-preview-summary';
  const scores = scoredTopics(report.scores);

  // AI-Pilot [AAP-841]: build locally, save via a temporary link, one build per tap
  const save = async () => {
    if (inFlight.current || !pdf || !config) return;
    inFlight.current = true;
    setPhase('saving');
    try {
      const blob = await pdf.buildPlanBlob({ report, receiptId: consentReceiptId ?? null, synthetic: config.synthetic, privacyEmail: config.privacyContactEmail });
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = pdf.pdfFileName();
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        // deferred so Safari has started reading the blob before it goes
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setSizeKb(Math.max(1, Math.round(blob.size / 1024)));
      track('pdf_downloaded');
      setPhase('done');
    } catch {
      setPhase('error');
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Page className="max-w-xl gap-6 px-6 py-8" busy={phase === 'loading'}>
      <div className="flex items-center gap-4">
        <motion.div
          animate={done && !still ? { rotate: [0, -6, 0] } : { rotate: 0 }}
          className={`grid size-16 shrink-0 place-items-center rounded-2xl transition-colors duration-500 ${done ? 'bg-success/15 text-success' : 'bg-primary/10 text-primary'}`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={done ? 'ok' : 'doc'} initial={still ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={still ? undefined : { scale: 0.5, opacity: 0 }} transition={{ duration: still ? 0 : 0.25 }}>
              {done ? <Check className="size-8" aria-hidden /> : <FileText className="size-8" aria-hidden />}
            </motion.span>
          </AnimatePresence>
        </motion.div>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-balance font-display text-3xl font-semibold">
            {done ? 'Report saved' : 'Save your report'}
          </h1>
          <p className="break-all text-sm text-muted-foreground">
            {pdf ? pdf.pdfFileName() : 'Your PDF plan'}{sizeKb != null && `, ${sizeKb} KB`}
          </p>
        </div>
      </div>

      <section tabIndex={0} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Report in the PDF" aria-describedby={summaryId}>
        <p id={summaryId} className="sr-only">
          {/* AI-Pilot [AAP-852, AAP-853]: summary counts the report sections; plan length from days */}
          {`Preview of your PDF: ${diet.toLowerCase()} ${report.dietPlan.days.length}-day diet plan, ${scores.length} topic scores, ${report.concerns.length} things to look at first, ${report.lifestyle.length} lifestyle tips, with safety notes and the disclaimer.`}
        </p>
        {/* AI-Pilot [AAP-854]: same section order as the PDF: doctor, scores, concerns, diet, lifestyle, disclaimer */}
        {(report.redFlags.length > 0 || report.consultText) && (
          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
            {report.redFlags.map(f => <p key={f.id} className="text-destructive">{f.text}</p>)}
            {report.consultText && <p>{report.consultText}</p>}
          </div>
        )}
        {/* AI-Pilot [AAP-852]: same scores, concerns and lifestyle sections as the PDF, text labels only */}
        {scores.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold">Scores by topic</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {scores.map(t => (
                <li key={t.id} className="flex flex-wrap gap-x-3 break-words">
                  <span className="font-medium">{t.label}</span>
                  <span className="text-muted-foreground">{t.level}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {report.concerns.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold">Things to look at first</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {report.concerns.map((c, i) => <li key={i} className="break-words">{c}</li>)}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Diet plan</h2>
          <DietTag diet={diet} />
        </div>
        <p className="text-sm text-muted-foreground">{report.dietPlan.label}</p>
        {/* AI-Pilot [AAP-853]: compact per-day grouping of the 7-day plan */}
        <ol className="flex flex-col gap-3">
          {report.dietPlan.days.map(d => (
            <li key={d.day} className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">Day {d.day}</h3>
              <ul className="flex flex-col gap-1 text-xs">
                {d.meals.map((m, i) => (
                  <li key={i} className="flex flex-col break-words">
                    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-medium">{m.name}</span>
                      {m.nonVeg && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-destructive">
                          <span aria-hidden className="grid size-3.5 shrink-0 place-items-center rounded-sm border border-destructive"><span className="size-1.5 rounded-full bg-destructive" /></span>
                          Non-vegetarian
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground">{m.items.join(', ')}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        {report.lifestyle.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <h3 className="text-sm font-semibold">Lifestyle</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {report.lifestyle.map((l, i) => <li key={i} className="break-words">{l}</li>)}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-2 border-t border-border pt-3 text-sm text-muted-foreground">
          <p>{report.disclaimer}</p>
        </div>
      </section>

      <section className="flex w-full flex-col gap-1 rounded-2xl bg-muted p-4 text-sm" aria-labelledby="receipt-heading">
        <h2 id="receipt-heading" className="font-medium">Your consent receipt</h2>
        {receipt && <p className="break-all font-mono tabular-nums">{receipt}</p>}
        {config?.privacyContactEmail && (
          <p className="text-muted-foreground">Email <span className="break-all font-medium text-foreground">{config.privacyContactEmail}</span> with only this receipt ID to withdraw your consent.</p>
        )}
        <p className="text-muted-foreground">Acknowledged within 24 hours, completed within 72 hours.</p>
      </section>

      <p className="text-sm text-muted-foreground empty:-mb-6" aria-live="polite">{status[phase]}</p>

      {phase === 'error' && (
        <Alert title="We couldn't prepare your PDF. Nothing was uploaded. Try again." className="border-destructive/40 bg-destructive/10 text-destructive">
          <Button variant="outline" className="mt-2 h-12 text-base" onClick={retry}><RotateCw aria-hidden /> Retry</Button>
        </Alert>
      )}

      <Button className="h-12 w-full text-base disabled:opacity-70" disabled={phase !== 'ready' && phase !== 'done'} onClick={save}>
        {phase === 'loading' ? <><Loader2 className="motion-safe:animate-spin" aria-hidden /> Preparing…</> : phase === 'saving' ? 'Saving…' : 'Download PDF'}
      </Button>

      <div className="flex w-full flex-col gap-1 rounded-2xl bg-muted p-4 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <ShieldCheck className="size-4 text-success" aria-hidden />
          Your answers are erased
        </span>
        <span className="text-muted-foreground">Nothing about your health, BMI or diet plan is kept on our side.</span>
      </div>

      <div className="flex w-full flex-col gap-2.5">
        <Button variant={done ? 'default' : 'outline'} size="lg" className="h-12 w-full text-base" onClick={() => go('feedback')}>Share anonymous feedback</Button>
        <Button variant="ghost" className="h-12 w-full text-base" onClick={finish}>Finish and clear session</Button>
      </div>
    </Page>
  );
}
