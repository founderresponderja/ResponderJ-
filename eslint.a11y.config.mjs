// RJ-A11Y.1: verificação automática de acessibilidade dos ecrãs (npm run lint:a11y, também na CI).
// Só as regras de acessibilidade (jsx-a11y); não é um lint de estilo.
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";

export default [
  {
    files: ["components/**/*.tsx", "App.tsx"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    // "react-hooks" só existe para reconhecer os comentários eslint-disable já escritos no código.
    plugins: { "jsx-a11y": jsxA11y, "react-hooks": { rules: { "exhaustive-deps": { create: () => ({}) } } } },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      // Rótulo com o campo dentro e o texto num <span>: acessível; a regra não vê o texto a esta profundidade.
      "jsx-a11y/label-has-associated-control": ["error", { depth: 4 }],
    },
  },
];
