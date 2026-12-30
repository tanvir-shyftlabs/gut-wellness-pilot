import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, CircleAlert, X } from 'lucide-react';
import { go } from '@/lib/router';
import { useSession } from '@/lib/session';
import { BOUNDS, bmi, validateBasics } from '@/lib/bmi';
import { cn } from '@/lib/utils';
import { Button as StatefulButton } from '@/components/aceternity/stateful-button';
import { Label, Select } from '@/components/ui/input';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { bmiBand, bmiBands, setDiet, type Diet } from '@/data';
import { Page, StepBar } from './shared';

const box = 'h-12 w-full rounded-xl border bg-card px-4 text-base transition-[border-color,box-shadow] duration-200';

/** Label above, input below, unit inside on the right: the same for every field. */
// AI-Pilot [AAP-829]: error shows once touched or non-empty, linked via aria-describedby
function Field({ id, label, unit, value, onChange, ok, hint, placeholder }: { id: string; label: string; unit: string; value: string; onChange: (v: string) => void; ok: boolean; hint: string; placeholder: string }) {
  const [blurred, setBlurred] = useState(false);
  const still = useReducedMotion();
  const touched = blurred || value.trim() !== '';
  const bad = touched && !ok;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <motion.div animate={bad && !still ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }} transition={{ duration: 0.35 }} className="relative">
        <input
          id={id}
          inputMode="decimal"
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={() => setBlurred(true)}
          aria-invalid={bad}
          aria-describedby={bad ? errorId : undefined}
          className={cn(box, 'pr-24 tabular-nums outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25', bad ? 'border-destructive' : ok && touched ? 'border-success' : 'border-border')}
        />
        <span className="pointer-events-none absolute right-4 top-1/2 flex -translate-y-1/2 items-center gap-2 text-sm text-muted-foreground">
          {unit}
          <AnimatePresence>
            {touched && (
              <motion.span
                key={ok ? 'ok' : 'bad'}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                className={cn('grid size-5 place-items-center rounded-full', ok ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive')}
              >
                {ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      </motion.div>
      <AnimatePresence>
        {bad && (
          <motion.p id={errorId} initial={still ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1.5 overflow-hidden text-sm text-destructive">
            <CircleAlert aria-hidden className="size-4 shrink-0" />
            {hint}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

const diets: { value: Diet; note: string }[] = [
  { value: 'Vegetarian', note: 'No meat, fish or eggs' },
  { value: 'Non-vegetarian', note: 'Includes eggs, chicken, fish or meat' },
];

const str = (n: number | null) => (n === null ? '' : String(n));
const [ageLo, ageHi] = BOUNDS.age;
const [hLo, hHi] = BOUNDS.heightCm;
const [wLo, wHi] = BOUNDS.weightKg;

// AI-Pilot [AAP-829]: basics held in the in-memory session; redirects to consent without a receipt
export function AboutYou() {
  const session = useSession();
  const { basics, diet, consentReceiptId } = session;
  const [age, setAge] = useState(str(basics.age));
  const [gender, setGender] = useState(basics.gender);
  const [h, setH] = useState(str(basics.heightCm));
  const [w, setW] = useState(str(basics.weightKg));
  const [leaving, setLeaving] = useState(false);
  const still = useReducedMotion();
  useEffect(() => { if (!consentReceiptId) go('consent'); }, [consentReceiptId]);

  const ok = validateBasics({ age, heightCm: h, weightKg: w });
  const hn = Number(h);
  const wn = Number(w);
  const fieldsOk = ok.age && ok.heightCm && ok.weightKg;
  const valid = fieldsOk && diet !== null;
  const bmiOk = ok.heightCm && ok.weightKg;
  const v = bmiOk ? bmi(hn, wn) : 0;
  const band = bmiBand(v);
  const pos = Math.max(0, Math.min(100, ((v - 12) / (35 - 12)) * 100));
  const reason = diet === null ? 'Choose a diet preference' : !fieldsOk ? 'Fix the highlighted fields' : null;

  // Commit on every change so going back keeps the values; invalid entries are held as null.
  const commit = (next: { age?: string; gender?: string; h?: string; w?: string }) => {
    const a = next.age ?? age, g = next.gender ?? gender, hh = next.h ?? h, ww = next.w ?? w;
    const c = validateBasics({ age: a, heightCm: hh, weightKg: ww });
    session.setBasics({
      age: c.age ? Number(a) : null,
      gender: g,
      heightCm: c.heightCm ? Number(hh) : null,
      weightKg: c.weightKg ? Number(ww) : null,
    });
  };
  const onAge = (x: string) => { setAge(x); commit({ age: x }); };
  const onGender = (x: string) => { setGender(x); commit({ gender: x }); };
  const onH = (x: string) => { setH(x); commit({ h: x }); };
  const onW = (x: string) => { setW(x); commit({ w: x }); };
  // setDiet in data.ts bridges questions/report/download until they read the session.
  const pick = (d: Diet) => { session.setDiet(d); setDiet(d); };
  const next = () =>
    new Promise<void>(res => {
      setTimeout(() => {
        setLeaving(true);
        setTimeout(() => { go('questions'); res(); }, 350);
      }, 900);
    });

  if (!consentReceiptId) return null;

  return (
    <Page className={cn('max-w-xl gap-6 px-6 py-8 transition-[opacity,transform,filter] duration-300', leaving && '-translate-x-8 opacity-0 blur-sm')}>
      <StepBar step={1} fill={valid ? 0.85 : 0.5} />
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">A few basics about you</h1>
        <p className="text-muted-foreground">We use these to calculate your BMI and size your portions. Nothing is saved.</p>
      </div>

      <div className="flex flex-col gap-5">
        <Field id="age" label="Age" unit="years" value={age} onChange={onAge} ok={ok.age} placeholder="e.g. 34" hint={`Enter an age from ${ageLo} to ${ageHi}`} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="gender">Gender</Label>
          <Select id="gender" value={gender} onChange={e => onGender(e.target.value)} className="h-12 w-full rounded-xl px-4 text-base transition-shadow focus:ring-2 focus:ring-primary/25">
            <option>Female</option>
            <option>Male</option>
            <option>Another gender</option>
            <option>Prefer not to say</option>
          </Select>
        </div>
        <Field id="h" label="Height" unit="cm" value={h} onChange={onH} ok={ok.heightCm} placeholder="e.g. 170" hint={`Enter a height from ${hLo} to ${hHi} cm`} />
        <Field id="w" label="Weight" unit="kg" value={w} onChange={onW} ok={ok.weightKg} placeholder="e.g. 65" hint={`Enter a weight from ${wLo} to ${wHi} kg`} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium leading-none">Diet preference</legend>
          <div role="radiogroup" aria-required="true" aria-label="Diet preference" aria-describedby={diet === null ? 'diet-hint' : undefined} className="flex flex-col gap-2.5">
            {diets.map(d => {
              const on = diet === d.value;
              return (
                <motion.button
                  key={d.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pick(d.value)}
                  whileTap={{ scale: 0.97 }}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-card hover:bg-muted',
                  )}
                >
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
                    {on && <Check className="size-3.5" />}
                  </span>
                  <span className="flex flex-1 flex-col">
                    {d.value}
                    <span className="text-sm font-normal text-muted-foreground">{d.note}</span>
                  </span>
                  <span aria-hidden className={cn('grid size-4 shrink-0 place-items-center rounded-sm border-2', d.value === 'Vegetarian' ? 'border-success' : 'border-destructive')}>
                    <span className={cn('size-1.5 rounded-full', d.value === 'Vegetarian' ? 'bg-success' : 'bg-destructive')} />
                  </span>
                </motion.button>
              );
            })}
          </div>
          {diet === null && <p id="diet-hint" className="text-sm text-muted-foreground">Required. Your plan and questions follow this choice.</p>}
        </fieldset>
      </div>

      <section aria-live="polite" className="rounded-2xl bg-muted p-5">
        {bmiOk ? (
          <>
            <div className="flex items-baseline justify-between">
              <Tooltip content="Body mass index is weight divided by height squared. It is a rough guide that ignores muscle, age and body shape.">
                <span className="text-sm font-medium underline decoration-dotted underline-offset-4">Your BMI</span>
              </Tooltip>
              <span className="font-display text-4xl font-semibold tabular-nums" data-testid="bmi-value">{v.toFixed(1)}</span>
            </div>
            <div className="relative mt-5 flex h-3 gap-1">
              {bmiBands.map(b => (
                <div key={b.name} className={`${b.tone} rounded-full ${b.name === band.name ? 'opacity-100' : 'opacity-40'} transition-opacity duration-300`} style={{ flex: b.to - b.from }} />
              ))}
              <motion.div
                className="absolute -top-1.5 size-6 -translate-x-1/2 rounded-full border-4 border-background bg-foreground shadow-md"
                animate={{ left: `${pos}%` }}
                // AI-Pilot [AAP-829]: marker eases over --duration-base, instant under reduced motion
                transition={still ? { duration: 0 } : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <AnimatePresence mode="wait">
              <motion.p
                key={band.name}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-4 text-sm"
              >
                <span className="font-medium">{band.name}</span> <span className="text-muted-foreground">({band.label}), using Indian cut-offs.</span>
              </motion.p>
            </AnimatePresence>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Enter height and weight to see your BMI</p>
        )}
      </section>

      {/* AI-Pilot [AAP-829]: visible reason above a disabled Continue; muted fill, not opacity */}
      {reason && <p id="continue-reason" className="-mb-3 text-sm text-foreground">{reason}</p>}
      <StatefulButton
        disabled={!valid}
        aria-describedby={reason ? 'continue-reason' : undefined}
        onClick={next}
        className="h-12 min-h-11 w-full bg-primary text-base text-primary-foreground hover:ring-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-foreground disabled:hover:ring-0"
      >
        Continue to questions
      </StatefulButton>
    </Page>
  );
}
