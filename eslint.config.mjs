import withNuxt from "./.nuxt/eslint.config.mjs";

export default withNuxt(
  {
    name: "file-manager/project-rules",
    rules: {
      "curly": ["error", "all"],
      "eqeqeq": ["error", "always", { null: "ignore" }],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "no-debugger": "error",
      "no-duplicate-imports": "error",
      "no-throw-literal": "error",
      "prefer-const": "error",
    },
  },
  {
    name: "file-manager/typescript-rules",
    files: ["**/*.{ts,tsx,vue}"],
    rules: {
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
);
