import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const backendImports = ['@backend', '@backend/**', '**/backend/**'];
const frontendImports = ['@frontend', '@frontend/**', '**/frontend/**'];
const appImports = ['@app/**', '**/app/**'];
const serverImports = ['server-only', 'node:*', '@supabase/**', 'next/headers', 'next/server'];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/frontend/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: [...backendImports, ...appImports, ...serverImports],
          message: 'Frontend code uses API clients and shared contracts; keep database and server code in src/backend.',
        }],
      }],
    },
  },
  {
    files: ['src/backend/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: [...frontendImports, ...appImports],
          message: 'Backend code must not depend on screens or route entry points; use shared contracts instead.',
        }],
      }],
    },
  },
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: [...backendImports, ...frontendImports, ...appImports, ...serverImports, 'next', 'next/**', 'react', 'react/**', 'react-dom', 'react-dom/**'],
          message: 'Shared code must be usable by both frontend and backend without UI, framework or database dependencies.',
        }],
      }],
    },
  },
  {
    files: ['src/backend/routes/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{
        group: [...frontendImports, ...appImports, '@backend/models/**', '@backend/db/**', '@backend/index', '**/models/**', '**/db/**', '**/*.service', '**/*.service.ts'],
        message: 'Routes attach authentication to controllers; database access belongs in models and business rules in services.',
      }] }],
    },
  },
  {
    files: ['src/backend/controllers/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{
        group: [...frontendImports, ...appImports, '@backend/models/**', '@backend/routes/**', '@backend/index', '**/models/**', '**/routes/**'],
        message: 'Controllers parse requests and call services; they must not bypass services or import route registrations.',
      }] }],
    },
  },
  {
    files: ['src/backend/models/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{
        group: [...frontendImports, ...appImports, '@backend/controllers/**', '@backend/routes/**', '@backend/index', '**/controllers/**', '**/routes/**', '**/*.service', '**/*.service.ts'],
        message: 'Models perform database access without depending on controllers, routes or services.',
      }] }],
    },
  },
  globalIgnores(['.next/**', 'coverage/**', 'test-results/**', 'playwright-report/**']),
]);
