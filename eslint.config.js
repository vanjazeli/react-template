import { join } from 'path'

import js from '@eslint/js'
import pluginQuery from '@tanstack/eslint-plugin-query'
import { importX } from 'eslint-plugin-import-x'
import perfectionist from 'eslint-plugin-perfectionist'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import unusedImports from 'eslint-plugin-unused-imports'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

import { customRules } from './eslint/index.js'

export default defineConfig([
  ...pluginQuery.configs['flat/recommended'],
  globalIgnores([
    'dist',
    '.tanstack',
    'src/common/components/ui',
    'src/setup/routeTree.gen.ts',
    'src/setup/i18n/i18n.types.d.ts',
    'public/mockServiceWorker.js',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactRefresh.configs.vite],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'import-x': importX,
      perfectionist: perfectionist,
      'react-hooks': reactHooks,
      'unused-imports': unusedImports,
      'custom-rules': customRules,
    },
    settings: {
      features: {
        srcDir: join(import.meta.dirname, 'src'),
      },
      'import-x/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.app.json',
        },
        node: {
          extensions: ['.js', '.jsx', '.ts', '.tsx'],
        },
      },
      'import-x/parsers': {
        '@typescript-eslint/parser': ['.ts', '.tsx'],
      },
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'error',
      'custom-rules/feature-barrels': 'error',
      'custom-rules/feature-boundaries': 'error',
      'custom-rules/feature-placement': 'error',
      'custom-rules/feature-structure': 'error',
      'custom-rules/features-barrel-file-enforcement': 'error',
      'custom-rules/file-content': 'error',
      'custom-rules/file-structure': 'error',
      'no-console': 'error',
      'no-alert': 'error',
      'no-implicit-coercion': [
        'error',
        {
          disallowTemplateShorthand: false,
          allow: [],
        },
      ],
      'prefer-template': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Default exports are not allowed. Use named exports instead.',
        },
        {
          selector: 'MemberExpression[object.name="React"]',
          message: 'Do not use React.* namespace imports. Import specific items directly (e.g., import { useState } from "react").',
        },
        {
          selector: 'JSXElement[openingElement.name.name="Fragment"]',
          message: 'Use the shorthand fragment syntax <></> instead of <Fragment>.',
        },
        {
          selector: 'JSXElement[openingElement.name.object.name="React"][openingElement.name.property.name="Fragment"]',
          message: 'Use the shorthand fragment syntax <></> instead of <React.Fragment>.',
        },
      ],
      '@typescript-eslint/no-restricted-types': [
        'error',
        {
          types: {
            FC: {
              message: 'Use plain function components with explicit props typing instead of FC',
            },
            FunctionComponent: {
              message: 'Use plain function components with explicit props typing instead of FunctionComponent',
            },
          },
        },
      ],
      '@typescript-eslint/array-type': [
        'error',
        {
          default: 'generic',
        },
      ],
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
        },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'typeAlias',
          format: ['PascalCase'],
          suffix: ['T'],
          failureMessage: 'Type alias names must be in PascalCase and end with "T" (e.g., UserT, ConfigT)',
        },
        {
          selector: 'enum',
          format: ['PascalCase'],
          suffix: ['E'],
          failureMessage: 'Enum names must be in PascalCase and end with "E" (e.g., StatusE, ColorE)',
        },
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase'],
          failureMessage:
            'Local variables must be in camelCase (or PascalCase for components). UPPER_CASE is only for module-level constants',
        },
        {
          selector: 'variable',
          modifiers: ['global'],
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
        },
        {
          selector: 'variable',
          modifiers: ['destructured'],
          format: null,
        },
        {
          selector: 'variable',
          modifiers: ['global', 'const', 'exported'],
          types: ['array', 'number', 'string', 'boolean'],
          format: ['UPPER_CASE'],
          failureMessage: 'Exported module-level constants must be in UPPER_CASE (e.g., NAV_ITEMS, MAX_RETRIES)',
        },
      ],
      '@typescript-eslint/no-empty-interface': 'error',
      'import-x/no-cycle': [
        'error',
        {
          maxDepth: 10,
          ignoreExternal: true,
        },
      ],
      'perfectionist/sort-exports': [
        'error',
        {
          type: 'alphabetical',
          order: 'asc',
          ignoreCase: true,
        },
      ],
      'perfectionist/sort-named-exports': [
        'error',
        {
          type: 'alphabetical',
          order: 'asc',
          ignoreCase: true,
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*', './*'],
              message: 'Use absolute imports (@/common/*, @/features/*, @/setup/*) instead of relative imports.',
            },
            {
              group: ['@common/*', '@features/*', '@setup/*'],
              message: 'Use the @/ prefix style (@/common/*, @/features/*, @/setup/*) instead of @common/*, @features/*, or @setup/*.',
            },
            {
              group: ['@/common/components/ui', '@/common/components/ui/*'],
              message:
                'Do not import from components/ui: it is only a temporary, git-ignored folder where `npm run ui:add` installs shadcn components. Move the component into the matching components subfolder (atoms, molecules, organisms or templates), align it with the project conventions, and import it from there.',
            },
          ],
        },
      ],
      'import-x/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              target: './src/common/**/*',
              from: './src/features/**/*',
              message: 'common cannot import from features. The dependency flow is: common → features → routes → setup',
            },
            {
              target: './src/common/**/*',
              from: './src/routes/**/*',
              message: 'common cannot import from routes. The dependency flow is: common → features → routes → setup',
            },
            {
              target: './src/common/**/*',
              from: './src/setup/**/*',
              message: 'common cannot import from setup. The dependency flow is: common → features → routes → setup',
            },
            {
              target: './src/features/**/*',
              from: './src/routes/**/*',
              message: 'features cannot import from routes. The dependency flow is: common → features → routes → setup',
            },
            {
              target: './src/features/**/*',
              from: './src/setup/**/*',
              message: 'features cannot import from setup. The dependency flow is: common → features → routes → setup',
            },
            {
              target: './src/routes/**/*',
              from: './src/setup/**/*',
              message: 'routes cannot import from setup. The dependency flow is: common → features → routes → setup',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-empty-interface': 'off',
    },
  },
])
