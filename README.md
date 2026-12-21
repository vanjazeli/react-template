# React Template

React + TypeScript + Vite, TanStack Router and Query, Tailwind, shadcn/ui (Base UI), MSW.

## Setup

Requires Node 22.13+ (or 24+).

1. Install and run:

   ```sh
   npm install
   cp .env.example .env
   npm run dev
   ```

   Open http://localhost:5173. With `VITE_MSW_ENABLED=true` (the default) the API is mocked, so you can log in with any email and password.

2. Recommended when starting a new project: update shadcn/ui to its latest version once, by following [SHADCN.md](SHADCN.md) (or point your coding agent to it). Commit the result before writing any code.

3. Start coding: read [AGENTS.md](AGENTS.md) first, or point your coding agent to it.

In VS Code, install the recommended extensions (prompted on open): files are formatted and lint-fixed on save.

## Environment

| Variable           | Meaning                                       |
| ------------------ | --------------------------------------------- |
| `VITE_BACKEND_URL` | API base URL (`https://api.example.com`)      |
| `VITE_MSW_ENABLED` | `true` mocks the API in dev with MSW handlers |

## Scripts

| Script                  | Does                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Start the dev server                                                                                                          |
| `npm run build`         | Type-check and build to `dist/`                                                                                               |
| `npm run precommit`     | knip, rule tests, Prettier, TypeScript and ESLint (runs on commit)                                                            |
| `npm run lint:fix`      | Fix lint errors that can be fixed automatically                                                                               |
| `npm run format:fix`    | Format all files                                                                                                              |
| `npm run ui:add <name>` | Install a shadcn component into the temporary `components/ui/` folder; move it into `components/atoms` (etc.) before using it |

## Why shadcn/ui is pinned

shadcn/ui is not a library: `ui:add` copies a component's source into this project, and from then on we own and adapt that code. Updating shadcn later would mean re-pulling components over our changes, which can break them or lose those changes. So shadcn is updated once, when a project starts (see Setup), and then stays pinned: `npm run ui:add` always installs components from that same version, so every component in the project comes from one consistent version.

## Conventions

Folder structure, naming and file rules are enforced by ESLint. Read [AGENTS.md](AGENTS.md) before adding code, or point your coding agent to it. To update shadcn/ui, read [SHADCN.md](SHADCN.md), or point your coding agent to it.
