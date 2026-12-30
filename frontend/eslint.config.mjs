import { FlatCompat } from '@eslint/eslintrc';

// AI-Pilot [AAP-817]: flat ESLint config extending next/core-web-vitals
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default [
  { ignores: ['dist/**', '.next/**', 'node_modules/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals'),
];
