import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
	globalIgnores(['**/dist', '**/coverage', '.claude', '.deploy']),
	{
		files: ['**/*.{ts,tsx}'],
		extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	{
		files: ['server/**/*.ts'],
		languageOptions: { globals: globals.node },
	},
	{
		files: ['web/**/*.{ts,tsx}'],
		extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
		languageOptions: { globals: globals.browser },
	},
	{
		files: ['**/*.js'],
		languageOptions: { globals: globals.node },
	},

	// Formatting. Unlike Prettier, these rules never add or remove line breaks
	// on their own: wrapping of calls, arrays and objects stays as written.
	stylistic.configs.customize({
		indent: 'tab',
		quotes: 'single',
		semi: true,
		braceStyle: '1tbs',
		arrowParens: true,
		commaDangle: 'always-multiline',
	}),
	{
		rules: {
			// JSX props always stay on the tag's line; --fix joins wrapped ones.
			'@stylistic/exp-jsx-props-style': ['error', { singleLine: { maxItems: 999 }, multiLine: { minItems: 999 } }],
			'@stylistic/jsx-first-prop-new-line': ['error', 'never'],
			'@stylistic/jsx-closing-bracket-location': ['error', 'after-props'],
			'@stylistic/jsx-max-props-per-line': 'off',
			// Don't force each JSX child onto its own line.
			'@stylistic/jsx-one-expression-per-line': 'off',
		},
	},
]);
