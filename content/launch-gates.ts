import { z } from 'zod';
import { checkUnique, id, text } from './schemas';

// AI-Pilot [AAP-820]: launch gates; an approved gate must name its approver and date.
export const LAUNCH_GATE_IDS = [
  'clinical',
  'legal',
  'privacy-mailbox-residency',
  'security',
  'per-ip-decision',
  'product-owner-release',
] as const;

export const launchGateSchema = z
  .object({
    id: z.enum(LAUNCH_GATE_IDS),
    name: text,
    owner: text,
    status: z.enum(['pending', 'approved']),
    approver: text.optional(),
    approvedOn: z.iso.date().optional(),
  })
  .refine(g => g.status !== 'approved' || (g.approver && g.approvedOn), {
    message: 'an approved gate needs approver and approvedOn',
  });

export const launchGatesSchema = z
  .array(launchGateSchema)
  .superRefine((gates, ctx) => checkUnique(gates.map(g => g.id), 'launch gate id', ctx));

export const launchGates = launchGatesSchema.parse([
  { id: 'clinical', name: 'Clinical and nutrition review', owner: 'Qualified clinical professional, not yet named', status: 'pending' },
  { id: 'legal', name: 'Legal review', owner: 'Legal professional, not yet named', status: 'pending' },
  { id: 'privacy-mailbox-residency', name: 'Privacy mailbox and data residency', owner: 'Privacy and compliance team', status: 'pending' },
  { id: 'security', name: 'Security review', owner: 'Engineering', status: 'pending' },
  { id: 'per-ip-decision', name: 'Per-IP limit decision', owner: 'Product owner', status: 'pending' },
  { id: 'product-owner-release', name: 'Product owner release sign-off', owner: 'Product owner', status: 'pending' },
]);

export type LaunchGate = z.infer<typeof launchGateSchema>;
