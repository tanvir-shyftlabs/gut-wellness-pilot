import { PLACEHOLDER_EXCERPT, referenceSchema } from './schema';

// AI-Pilot [AAP-820]: WHO placeholder reference, no quoted text.
export const who = referenceSchema.parse({
  id: 'who',
  source: 'WHO',
  title: 'World Health Organization (WHO): healthy diet guidance (placeholder)',
  excerpt: PLACEHOLDER_EXCERPT,
  url: 'https://www.who.int',
  reviewStatus: 'draft',
});
