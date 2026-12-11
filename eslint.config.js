import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  // Rules of Hooks and exhaustive dependency checks for the React client.
  { files: ['client/**/*.{ts,tsx}'], ...reactHooks.configs.flat['recommended-latest'] },
  {
    // Layering: the browser bundle may use shared packages, never server code.
    files: ['client/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/server/**', '@repodb/server', '@repodb/server/*'], message: 'client must not import server code; use packages/* for shared logic.' },
          ],
        },
      ],
    },
  },
  {
    files: ['client/src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/ui/**', '**/ui', '**/components/**', '**/pages/**'], message: 'client/src/core must stay headless (no UI/component/page imports).' },
          ],
          paths: [
            { name: 'react-dom', message: 'client/src/core must not import react-dom.' },
          ],
        },
      ],
    },
  },
  {
    files: ['client/src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/core/**'], message: 'client/src/ui must stay pure presentational (no core imports).' },
          ],
        },
      ],
    },
  },
  {
    files: ['client/src/pages/**/*.{ts,tsx}', 'client/src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/core/api', '**/core/ownership'], message: 'pages and components must go through core/actions and core/hooks, not core/api or core/ownership.' },
          ],
        },
      ],
    },
  },
);
