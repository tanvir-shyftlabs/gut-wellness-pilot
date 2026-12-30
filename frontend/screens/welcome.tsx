import { motion, useReducedMotion } from 'motion/react';
import { Lock, ShieldCheck, Timer } from 'lucide-react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import { FlipWords } from '@/components/aceternity/flip-words';
import { HoverBorderGradient } from '@/components/aceternity/hover-border-gradient';
import { DottedGlowBackground } from '@/components/aceternity/dotted-glow-background';
import { Page } from './shared';
import { BodyScene } from './three-d';

// Colon frame, then the small intestine folding inside it: drawn once on load.
export const colon = 'M40 60 V220 H160 V60 H128 M40 60 H72';
export const gut = 'M100 24 C100 44 70 40 76 64 C82 86 126 74 124 98 C122 120 78 108 80 132 C82 154 124 142 122 166 C120 188 92 182 100 204';

export function GutDrawing({ className }: { className?: string }) {
  const still = useReducedMotion();
  const draw = (delay: number) => ({
    initial: { pathLength: still ? 1 : 0 },
    animate: { pathLength: 1 },
    transition: { duration: still ? 0 : 2.6, delay: still ? 0 : delay, ease: [0.16, 1, 0.3, 1] as const },
  });
  return (
    <svg viewBox="0 0 200 244" className={className} role="img" aria-label="Outline of the digestive tract">
      <motion.path d={colon} fill="none" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" className="stroke-chart-1/40" {...draw(0)} />
      <motion.path d={gut} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-primary" {...draw(0.5)} />
      <circle cx="100" cy="24" r="6" className="fill-accent" />
    </svg>
  );
}

const promises = [
  [Lock, 'Nothing is stored', 'Your answers are erased when your report is ready.'],
  [Timer, 'About 10 minutes', 'Around 20 questions, fewer if you have no symptoms.'],
  [ShieldCheck, 'Wellness, not diagnosis', 'This is guidance, not medical advice.'],
] as const;

export function Welcome() {
  const still = useReducedMotion();
  return (
    <div className="relative min-h-full overflow-hidden bg-background">
      <DottedGlowBackground
        className="pointer-events-none"
        gap={18}
        radius={1.5}
        opacity={0.35}
        colorLightVar="--primary"
        colorDarkVar="--primary"
        glowColorLightVar="--accent"
        glowColorDarkVar="--accent"
      />
      <Page className="relative z-10 max-w-4xl gap-8 px-6 pb-8 pt-10">
        <div className="grid flex-1 gap-8 @3xl:grid-cols-[1.2fr_1fr] @3xl:items-center">
          <div className="flex flex-col gap-5">
            <h1 className="text-balance text-5xl font-semibold leading-[1.02] @3xl:text-7xl">
              Understand your <FlipWords words={['gut', 'meals', 'sleep', 'water']} className="px-0 text-primary" /> in ten minutes
            </h1>
            <p className="max-w-[52ch] text-base text-muted-foreground">
              Answer a short quiz that adapts to you. Get a wellness report and an Indian diet plan you can download as a PDF.
            </p>
            <motion.div
              initial={still ? false : { opacity: 0, y: 24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 160, damping: 16, delay: still ? 0 : 1.3 }}
              className="flex flex-col items-start gap-3 pt-2"
            >
              {/* AI-Pilot [AAP-829]: count the start, then go to consent */}
              <HoverBorderGradient onClick={() => { track('started'); go('consent'); }} className="px-7 py-3.5 text-base font-medium">
                Start my assessment
              </HoverBorderGradient>
              <p className="text-sm text-muted-foreground">No sign-up. Adults 18 and over.</p>
            </motion.div>
          </div>
          <motion.div
            initial={still ? false : { opacity: 0, scale: 0.92, rotateY: -25 }}
            animate={{ opacity: 1, scale: 1, rotateY: 0 }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-64 @3xl:w-80"
          >
            <BodyScene />
          </motion.div>
        </div>
        <ul className="grid gap-4 text-sm @3xl:grid-cols-3">
          {promises.map(([I, t, d], k) => (
            <motion.li
              key={t}
              initial={still ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: still ? 0 : 1.6 + k * 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="flex gap-3"
            >
              <I className="mt-0.5 size-5 shrink-0 text-primary" />
              <span>
                <span className="block font-medium">{t}</span>
                <span className="text-muted-foreground">{d}</span>
              </span>
            </motion.li>
          ))}
        </ul>
      </Page>
    </div>
  );
}
