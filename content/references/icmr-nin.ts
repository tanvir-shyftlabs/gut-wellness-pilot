import { PLACEHOLDER_EXCERPT, referenceSchema } from './schema';

// AI-Pilot [AAP-820]: ICMR-NIN placeholder reference, no quoted text.
export const icmrNin = referenceSchema.parse({
  id: 'icmr-nin',
  source: 'ICMR-NIN',
  title: 'Indian Council of Medical Research, National Institute of Nutrition (ICMR-NIN): dietary guidelines (placeholder)',
  excerpt: PLACEHOLDER_EXCERPT,
  url: 'https://www.nin.res.in',
  reviewStatus: 'draft',
});
