module.exports = [
  { ignores: ['.data/**', 'dist/**'] },
  {
    files: ['**/*.js', '**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { process: 'readonly', console: 'readonly', __dirname: 'readonly', Buffer: 'readonly' }
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'all', argsIgnorePattern: '^_', caughtErrors: 'none' }]
    }
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      globals: { test: 'readonly', expect: 'readonly', beforeAll: 'readonly', afterAll: 'readonly' }
    }
  }
];
