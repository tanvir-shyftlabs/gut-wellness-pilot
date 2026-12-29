import type { ComponentType } from 'react';
import { Welcome } from './screens/welcome';
import { Consent } from './screens/consent';
import { AboutYou } from './screens/about-you';
import { Questions } from './screens/questions';
import { Generating } from './screens/generating';
import { Report } from './screens/report';
import { Download } from './screens/download';
import { Feedback } from './screens/feedback';
import { Study } from './screens/study';

// Written by the prototyper: the title and every screen, in the order the prototype bar lists them.
export interface ScreenDef {
  id: string;
  title: string;
  role: string;
  viewport: 'phone' | 'desktop';
  component: ComponentType;
}

export interface PrototypeDef {
  title: string;
  screens: ScreenDef[];
  /** Optional sample person per role for the toolbar, e.g. `{ Member: 'Maya Chen' }`. */
  personas?: Record<string, string>;
}

export const prototype: PrototypeDef = {
  title: 'Gut wellness check',
  screens: [
    { id: 'welcome', title: 'Welcome', role: 'Participant', viewport: 'phone', component: Welcome },
    { id: 'consent', title: 'Consent', role: 'Participant', viewport: 'phone', component: Consent },
    { id: 'about-you', title: 'About you', role: 'Participant', viewport: 'phone', component: AboutYou },
    { id: 'questions', title: 'Questions', role: 'Participant', viewport: 'phone', component: Questions },
    { id: 'generating', title: 'Making your report', role: 'Participant', viewport: 'phone', component: Generating },
    { id: 'report', title: 'Your report', role: 'Participant', viewport: 'desktop', component: Report },
    { id: 'download', title: 'Download PDF', role: 'Participant', viewport: 'phone', component: Download },
    { id: 'feedback', title: 'Feedback', role: 'Participant', viewport: 'phone', component: Feedback },
    { id: 'study', title: 'Pilot health', role: 'Study lead', viewport: 'desktop', component: Study },
  ],
  personas: { Participant: 'Aarav Mehta', 'Study lead': 'Neha Iyer' },
};
