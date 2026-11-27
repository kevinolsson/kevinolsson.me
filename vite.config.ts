import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@mdx-js/rollup";

export default defineConfig({
  plugins: [
    { enforce: "pre", ...mdx() },
    react({ include: /\.(mdx|js|jsx|ts|tsx)$/ }),
    tailwindcss()
  ],
  resolve: {
    // Absolute imports like `components/Home/Home` resolve via the `paths` in tsconfig.json
    tsconfigPaths: true
  },
  server: { port: 3000 },
  preview: { port: 3000 },
  build: { outDir: "build" }
});
