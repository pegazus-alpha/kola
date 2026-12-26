import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/dist-demo/**', '**/dev-dist/**', '**/drizzle/**', '**/node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
      // Un effet écrit sans accolades renvoie la valeur de son expression : React la prend pour une fonction
      // de nettoyage et plante au démontage si elle n'en est pas une.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/] > ArrowFunctionExpression[expression=true]',
          message: 'Écrivez le corps de l’effet entre accolades : il ne doit rien renvoyer d’autre qu’une fonction de nettoyage.',
        },
      ],
    },
  },
);
