import { z } from 'zod';
import { reviewStatus, text } from './schemas';

// AI-Pilot [AAP-820]: withdrawal steps; consumer fills {privacyEmail} from PRIVACY_CONTACT_EMAIL.
export const withdrawalSchema = z.object({
  text: z.array(text).min(1),
  acknowledgeWithinHours: z.number().int().positive(),
  completeWithinHours: z.number().int().positive(),
  reviewStatus,
});

const acknowledgeWithinHours = 24;
const completeWithinHours = 72;

export const withdrawalText = withdrawalSchema.parse({
  text: [
    'Email {privacyEmail} to withdraw your consent and delete your answers.',
    `We will confirm we received your request within ${acknowledgeWithinHours} hours.`,
    `We will finish deleting your data within ${completeWithinHours} hours and tell you when it is done.`,
  ],
  acknowledgeWithinHours,
  completeWithinHours,
  reviewStatus: 'draft',
});

export type Withdrawal = z.infer<typeof withdrawalSchema>;
