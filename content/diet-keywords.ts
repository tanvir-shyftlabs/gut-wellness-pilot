import { z } from 'zod';
import { checkUnique, text } from './schemas';

// AI-Pilot [AAP-820]: lowercase food words used to keep non-veg items out of vegetarian plans.
const keywordList = z.array(text.regex(/^[a-z][a-z -]*$/, 'must be lowercase words')).min(1);

export const dietKeywordsSchema = z
  .object({ meat: keywordList, fish: keywordList, egg: keywordList })
  .superRefine((k, ctx) => checkUnique([...k.meat, ...k.fish, ...k.egg], 'diet keyword', ctx));

export const dietKeywords = dietKeywordsSchema.parse({
  meat: ['chicken', 'mutton', 'lamb', 'goat', 'beef', 'pork', 'keema', 'bacon', 'ham', 'sausage', 'meat'],
  fish: ['fish', 'rohu', 'pomfret', 'surmai', 'salmon', 'tuna', 'prawn', 'shrimp', 'crab', 'seafood'],
  egg: ['egg', 'eggs', 'omelette', 'anda'],
});

export type DietKeywords = z.infer<typeof dietKeywordsSchema>;
