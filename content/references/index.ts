import { z } from 'zod';
import { checkUnique } from '../schemas';
import { referenceSchema } from './schema';
import { icmrNin } from './icmr-nin';
import { who } from './who';
import { fssai } from './fssai';
import { nhm } from './nhm';
import { mohfw } from './mohfw';

// AI-Pilot [AAP-820]: all reference excerpts, unique by id.
export const referencesSchema = z
  .array(referenceSchema)
  .superRefine((refs, ctx) => checkUnique(refs.map(r => r.id), 'reference id', ctx));

export const references = referencesSchema.parse([icmrNin, who, fssai, nhm, mohfw]);

export { referenceSchema, type Reference } from './schema';
