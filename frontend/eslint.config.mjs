import coreWebVitals from 'eslint-config-next/core-web-vitals';

// AI-Pilot [AAP-817, AAP-823]: native flat config from eslint-config-next 16
const config = [
  { ignores: ['dist/**', '.next/**', 'node_modules/**', 'next-env.d.ts'] },
  ...coreWebVitals,
];

export default config;
