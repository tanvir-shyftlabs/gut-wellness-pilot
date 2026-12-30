// AI-Pilot [AAP-831]: mirror of content/launch-gates.ts (kept in sync by tests/launch-gates-sync.test.ts); null when pending
const launchGates = [
  { id: 'clinical', name: 'Clinical and nutrition review', status: 'pending', approver: null, approvedOn: null },
  { id: 'legal', name: 'Legal review', status: 'pending', approver: null, approvedOn: null },
  { id: 'privacy-mailbox-residency', name: 'Privacy mailbox and data residency', status: 'pending', approver: null, approvedOn: null },
  { id: 'security', name: 'Security review', status: 'pending', approver: null, approvedOn: null },
  { id: 'per-ip-decision', name: 'Per-IP limit decision', status: 'pending', approver: null, approvedOn: null },
  { id: 'product-owner-release', name: 'Product owner release sign-off', status: 'pending', approver: null, approvedOn: null },
];

module.exports = { launchGates };
