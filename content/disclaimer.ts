import { z } from 'zod';
import { reviewStatus, text } from './schemas';

// AI-Pilot [AAP-820]: report disclaimer and consult-a-professional copy, draft until clinical sign-off.
const draftCopy = z.object({ text: z.array(text).min(1), reviewStatus });

export const disclaimerSchema = draftCopy.extend({ consultProfessional: draftCopy });

export const disclaimer = disclaimerSchema.parse({
  text: [
    'This report is general wellness information. It is not a medical diagnosis or treatment.',
    'It is based only on your answers and has not been checked by a doctor or dietitian.',
  ],
  reviewStatus: 'draft',
  consultProfessional: {
    text: [
      'If you have ongoing symptoms, a health condition or take regular medicines, talk to a doctor or registered dietitian before changing your diet.',
    ],
    reviewStatus: 'draft',
  },
});

export type Disclaimer = z.infer<typeof disclaimerSchema>;
