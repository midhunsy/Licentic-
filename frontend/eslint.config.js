import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      // Capitalised names are components used in JSX (also when received as props, e.g. { icon: Icon })
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^[A-Z_]', caughtErrorsIgnorePattern: '^_' }],
    },
  },
  // shadcn/ui files export variant helpers and context files export their hooks next to the
  // provider: standard patterns; the rule only affects dev hot-reload granularity
  {
    files: ['src/components/ui/**', 'src/context/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  // Build tooling runs in Node, not the browser
  {
    files: ['*.config.js'],
    languageOptions: { globals: globals.node },
  },
])
