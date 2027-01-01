module.exports = {
  root: true,
  env: {
    node: true,
    browser: true,
    es2022: true,
  },
  ignorePatterns: ['packages/mobile/**', '**/dist/**'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
    'plugin:import/recommended',
    'plugin:import/typescript',
    'prettier',
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    ecmaFeatures: {
      jsx: true,
    },
  },
  plugins: [
    '@typescript-eslint',
    'react',
    'react-hooks',
    'import',
  ],
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-function-return-type': [
      'warn',
      {
        allowExpressions: true,
        allowTypedFunctionExpressions: true,
      },
    ],
    'import/order': [
      'error',
      {
        groups: [
          'builtin',
          'external',
          'internal',
          'parent',
          'sibling',
          'index',
        ],
        alphabetize: {
          order: 'asc',
          caseInsensitive: true,
        },
      },
    ],
    'react/react-in-jsx-scope': 'off',
    'react/prop-types': 'off',
    // Type-checking already catches missing default exports; the TS resolver
    // false-positives on React's UMD-style `export =` default export.
    'import/default': 'off',
    // The TS resolver resolves subpaths like `date-fns/locale` to the same
    // file as `date-fns`, so --fix unsafely merges them into one import
    // statement, pulling in bindings that don't exist on the base module.
    'import/no-duplicates': 'off',
    // `bcrypt.hash`, `cron.schedule`, `i18n.use`… are the documented way to call them
    'import/no-named-as-default-member': 'off',
    'no-console': [
      'warn',
      {
        allow: ['warn', 'error'],
      },
    ],
  },
  settings: {
    react: {
      version: 'detect',
    },
    'import/resolver': {
      typescript: {
        project: ['packages/web/tsconfig.json', 'packages/api/tsconfig.json', 'tsconfig.base.json'],
      },
    },
  },
  overrides: [
    {
      files: ['packages/api/**/*.ts'],
      rules: {
        // The server logs through console until pino is available (env, db, redis)
        'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      },
    },
    {
      files: ['**/__tests__/**', '**/*.test.ts', '**/*.test.tsx'],
      rules: {
        // Partial mocks are not worth typing in full
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/explicit-function-return-type': 'off',
      },
    },
  ],
};
