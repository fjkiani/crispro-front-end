/// <reference types="vitest" />
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

/** Canonical Render deploy root: oncology-coPilot/ (parent), not oncology-coPilot/oncology-coPilot/. */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/setupTests.js'],
      include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        '**/_archive/**',
        '**/e2e/**',
        '**/oncology-backend-minimal/**',
        '**/oncology-coPilot/src/**',
      ],
      css: false,
    },
  }),
);