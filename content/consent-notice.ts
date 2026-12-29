import { z } from 'zod';
import { reviewStatus, text } from './schemas';

// AI-Pilot [AAP-820]: versioned consent notice; privacy contact is the {privacyEmail} token.
export const consentNoticeSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/, 'must be semver'),
  text: z.array(text).min(1),
  ageConfirmationText: text,
  reviewStatus,
});

export const consentNotice = consentNoticeSchema.parse({
  version: '0.1.0-draft',
  text: [
    'This pilot asks about your meals, sleep, water, stress and digestion to build a wellness report for you.',
    'We store your answers without your name. We use them to create your report and to measure how well the pilot works.',
    'Taking part is your choice. You can stop at any time.',
    'You can withdraw your consent later. Email {privacyEmail} and we will delete your answers.',
  ],
  ageConfirmationText: 'I confirm I am 18 years or older and I agree to take part.',
  reviewStatus: 'draft',
});

export type ConsentNotice = z.infer<typeof consentNoticeSchema>;
