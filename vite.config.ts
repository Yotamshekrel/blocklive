import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import vercel from './vercel.json' with { type: 'json' };

// The local preview sends the production headers, so a blocked resource shows up before deploy.
const productionHeaders = Object.fromEntries(vercel.headers[0]!.headers.map(({ key, value }) => [key, value]));

export default defineConfig({
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  preview: { headers: productionHeaders },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['shared/**', 'scanner/**', 'src/**'],
      exclude: ['src/main.tsx', 'src/components/MapView.tsx', 'scanner/index.ts', '**/*.css'],
    },
  },
});
