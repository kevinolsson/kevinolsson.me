My personal site and blog: React, TypeScript, MDX, Tailwind CSS and Redux Toolkit, built with [Vite](https://vite.dev/) and managed with [Bun](https://bun.sh/).

## Updates
`1/24/2021` Changed entire project to TypeScript. I'm way behind the curve here but I have to get going right.

## Getting started

```sh
bun install
bun dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | What it does |
| --- | --- |
| `bun dev` | Dev server with hot reload on port 3000 (`bun start` works too). |
| `bun run build` | Type-checks, then builds the site into `build/`. |
| `bun run preview` | Serves the production build locally. |
| `bun run typecheck` | Type-checks only. |
| `bun run lint` | ESLint + Prettier (`bun run lint --fix` to fix). |
| `bun run storybook` | Storybook on port 6006. |
| `bun run build-storybook` | Static Storybook in `storybook-static/`. |

## Where things live

- `src/components/`: one folder per component, with its `*.stories.tsx`.
- `src/mdx/`: blog posts. Add a post by dropping in an `.mdx` file and registering it in `src/mdx/index.ts`. Imports inside `.mdx` files must be relative (`../components/...`).
- `src/index.css`: Tailwind setup and the design tokens: colors (light + dark), fonts, type scale and breakpoints. Tailwind's Preflight reset is deliberately off; the design relies on browser default margins.
- `src/data/`: site settings and the legacy project list.
- Imports like `components/Home/Home` resolve from `src/` (see `paths` in `tsconfig.json`).
- Dark mode follows the OS setting at load and is applied as a `.dark` class on `<html>`.

Deployed on Netlify (`netlify.toml`).
