import { Firestore } from '@google-cloud/firestore';

// AI-Pilot [AAP-816]: seed synthetic config into the local Firestore emulator only
async function main(): Promise<void> {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) {
    console.error('FIRESTORE_EMULATOR_HOST is not set. Start the emulator with npm run emulator:up, then run npm run seed.');
    process.exit(1);
  }
  const db = new Firestore({ projectId: process.env.GCP_PROJECT ?? 'demo-gut-wellness' });
  await db.doc('config/app').set({ reportsEnabled: true });
  console.log(`Seeded config/app {reportsEnabled: true} on ${host}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
