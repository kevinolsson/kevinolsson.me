import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import prettier from "eslint-plugin-prettier";

export default defineConfig(
  globalIgnores(["build", "storybook-static", "src.old"]),
  tseslint.configs.recommended,
  {
    files: ["**/*.{js,ts,tsx}"],
    plugins: { react, prettier },
    settings: { react: { version: "detect" } },
    rules: {
      "prettier/prettier": "error",
      "no-console": "error",
      "no-var": "error",
      camelcase: ["error", { properties: "never" }],
      "react/jsx-fragments": ["error", "element"],
      "@typescript-eslint/no-explicit-any": "off"
    }
  }
);
