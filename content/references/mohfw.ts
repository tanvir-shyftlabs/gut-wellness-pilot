import { PLACEHOLDER_EXCERPT, referenceSchema } from './schema';

// AI-Pilot [AAP-820]: MoHFW placeholder reference, no quoted text.
export const mohfw = referenceSchema.parse({
  id: 'mohfw',
  source: 'MoHFW',
  title: 'Ministry of Health and Family Welfare (MoHFW): health guidance (placeholder)',
  excerpt: PLACEHOLDER_EXCERPT,
  url: 'https://www.mohfw.gov.in',
  reviewStatus: 'draft',
});
