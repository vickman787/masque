import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    files: ['extension/src/**/*.{ts,tsx}', 'testdapp/src/**/*.js'],
    extends: [tseslint.configs.recommended],
    rules: {
      'no-eval': 'error',
      'no-debugger': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  { ignores: ['dist/**', 'contracts/**', 'node_modules/**'] },
);
