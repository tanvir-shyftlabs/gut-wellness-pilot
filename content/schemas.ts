import { z } from 'zod';

// AI-Pilot [AAP-820]: shared zod building blocks for every content file.
export const reviewStatus = z.enum(['draft', 'approved']);

export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const id = z.string().regex(ID_PATTERN, 'must be lowercase kebab-case');

export const EMAIL_PATTERN = /\S+@\S+/;
// Every text field rejects email addresses: the privacy contact is the {privacyEmail} token.
export const NO_EMAIL = (s: string) => !EMAIL_PATTERN.test(s);
export const text = z.string().trim().min(1).refine(NO_EMAIL, 'must not contain an email address');

export const option = z.object({ id, label: text });

/** Adds an issue for every value that appears more than once. */
export function checkUnique(values: string[], what: string, ctx: z.RefinementCtx) {
  const seen = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) ctx.addIssue({ code: 'custom', message: `duplicate ${what}: ${v}` });
    seen.add(v);
  }
}

export type ReviewStatus = z.infer<typeof reviewStatus>;
export type Option = z.infer<typeof option>;
