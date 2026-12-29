import { PLACEHOLDER_EXCERPT, referenceSchema } from './schema';

// AI-Pilot [AAP-820]: NHM placeholder reference, no quoted text.
export const nhm = referenceSchema.parse({
  id: 'nhm',
  source: 'NHM',
  title: 'National Health Mission (NHM): public health guidance (placeholder)',
  excerpt: PLACEHOLDER_EXCERPT,
  url: 'https://nhm.gov.in',
  reviewStatus: 'draft',
});
