# React Template

A starting point for React apps with a feature-based architecture that ESLint enforces, so the structure stays consistent as the project grows, whether people or coding agents write the code.

React + TypeScript + Vite, TanStack Router and Query, axios, Tailwind, shadcn/ui (Base UI), MSW.

## What's included

- Guest pages (login, register) and protected pages (home, about), with route guards based on an access token
- API layer built on TanStack Query, with an MSW mock for every request, so the app runs without a backend
- Custom ESLint rules that enforce folder structure, naming and where code lives, with error messages that say exactly what to move where
- A precommit check that runs knip (unused files, exports and dependencies), the ESLint rule tests, Prettier, TypeScript and ESLint
- shadcn/ui on Base UI, pinned to one version

## Setup

Requires Node 22.13+ (or 24+).

1. Create your project from this template (the **Use this template** button on GitHub, or `npx degit vanjazeli/react-template my-app`), then change `name` in `package.json`.

2. Install and run:

   ```sh
   npm install
   cp .env.example .env
   npm run dev
   ```

   Open http://localhost:5173. With `VITE_MSW_ENABLED=true` (the default) the API is mocked, so you can log in with any email and password.

3. Recommended when starting a new project: update shadcn/ui to its latest version once, by following [SHADCN.md](SHADCN.md) (or point your coding agent to it). Commit the result before writing any code.

4. Start coding: read [AGENTS.md](AGENTS.md) first, or point your coding agent to it.

In VS Code, install the recommended extensions (prompted on open): files are formatted and lint-fixed on save.

## Project structure

```
src/common     app-wide code: API client, UI components, providers, shared helpers
src/features   all product code, as a tree of features
src/routes     TanStack Router file routes that only connect pages to URLs
src/setup      app bootstrap: entry point, router, i18n, styles
```

Imports flow one way only: common → features → routes → setup. The full rules are in [AGENTS.md](AGENTS.md).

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
