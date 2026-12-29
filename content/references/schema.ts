import { z } from 'zod';
import { id, reviewStatus, text } from '../schemas';

// AI-Pilot [AAP-820]: reference excerpt shape; placeholders until the clinical team adds real excerpts.
export const referenceSchema = z.object({
  id,
  source: text,
  title: text,
  excerpt: text,
  url: z.url({ protocol: /^https$/ }).optional(),
  reviewStatus,
});

export const PLACEHOLDER_EXCERPT =
  'Placeholder: no excerpt has been chosen yet. The clinical team will add the reviewed text here.';

export type Reference = z.infer<typeof referenceSchema>;
