import { PLACEHOLDER_EXCERPT, referenceSchema } from './schema';

// AI-Pilot [AAP-820]: FSSAI placeholder reference, no quoted text.
export const fssai = referenceSchema.parse({
  id: 'fssai',
  source: 'FSSAI',
  title: 'Food Safety and Standards Authority of India (FSSAI): food safety guidance (placeholder)',
  excerpt: PLACEHOLDER_EXCERPT,
  url: 'https://www.fssai.gov.in',
  reviewStatus: 'draft',
});
