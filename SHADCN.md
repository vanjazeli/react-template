# Updating shadcn/ui

This project uses shadcn/ui with **Base UI** (`@base-ui/react`), never Radix. The shadcn version is pinned in two places, and they must always match:

- `package.json` → `"shadcn": "<version>"` (exact, no `^`; also provides `shadcn/tailwind.css`)
- `package.json` → `"ui:add": "npx shadcn@<version> add"`

`npm run ui:add <component>` therefore always installs components from the pinned version, never `@latest`. Components land in `src/common/components/ui/` (git-ignored staging) and must be moved into an atomic folder and aligned with the project rules (see `AGENTS.md`, section 4.1).

**Why it is pinned:** shadcn/ui copies component source into the project, and we then adapt it to our rules. Updating shadcn later means re-pulling components over our changes, which can break them or lose those changes. So run this process once when a new project starts from this template, commit, and leave the version pinned for the rest of development. Only run it again later on purpose, and then review every component diff carefully (step 6).

**Current version: 4.24.1** (style `base-vega`, base color `neutral`)

This process only updates shadcn. Do not update any other dependency as part of it.

## Components that came from shadcn

Keep this list up to date whenever a shadcn component is added to the project.

| shadcn component | Lives in                                               |
| ---------------- | ------------------------------------------------------ |
| `button`         | `src/common/components/atoms/Button/`                  |
| `sonner`         | `src/common/providers/ToastProvider/ToastProvider.tsx` |

## Process

Run these steps in order. Work in a scratch folder outside the repo for anything marked "reference".

1. **Find the latest version.** `npm view shadcn version`. If it equals the current version above, stop: nothing to do.

2. **Pin it.**
   - `npm install shadcn@<new> --save-exact`
   - Set `"ui:add": "npx shadcn@<new> add"` in `package.json`.
   - Check `git diff package.json`: only those two lines may change.

3. **Create a reference project** (outside the repo):

   ```sh
   npx shadcn@<new> init -t vite -b base -p vega -n app --no-monorepo --no-rtl -y
   ```

   If the flags changed, check `npx shadcn@<new> init --help`. Always pick the Base UI library (`-b base`) and the preset matching our `style` (`base-vega` → `vega`).

4. **Compare `components.json`** with the reference.
   - Keep our values for `tailwind.css` and `aliases`:
     - `components`: `@/common/components`
     - `ui`: `@/common/components/ui`
     - `utils`: `cn` (the npm package `cn` replaces shadcn's `lib/utils.ts`)
     - `lib`: `@/common/components/ui/lib` and `hooks`: `@/common/components/ui/hooks` (so everything shadcn generates lands in the git-ignored staging folder)
   - Add any new fields the reference has, with the reference's values. If `style` no longer exists, ask before changing it.

5. **Compare the CSS** with the reference `src/index.css`.
   - `src/setup/styles/index.css`: imports (`tailwindcss`, `tw-animate-css`, `shadcn/tailwind.css`) and the `dark` custom variant.
   - `src/setup/styles/config/variables.css`: every `:root` and `.dark` variable and the `@theme inline` mappings. Take the reference values; add new variables, remove dropped ones.
   - `src/setup/styles/config/base.css`: the `@layer base` rules.
   - `src/setup/styles/config/fonts.css`: keep our fonts. If the reference adds a new font variable (like `--font-heading`), map it to our fonts. Don't add font packages.

6. **Update the components** in the table above. For each one:
   - `npm run ui:add -- <component> --overwrite --yes`
   - Compare the new file in `src/common/components/ui/` with our aligned copy and carry over the changes (classes, props, Base UI API changes) while keeping our structure: `X.tsx` with one component, variants in `X.consts.ts`, props in `X.types.ts`.
   - If `ui:add` changed `package.json` (shadcn installs its dependencies), revert those lines unless the component needs a newer version to work, and say so in your summary.

7. **Verify.**
   - `npm run precommit`
   - `npm run build`
   - Start `npm run dev` and check the shadcn components still look and behave right.

8. **Update this file**: the "Current version" line and the components table.

9. **Summarise** for the user: the old and new version, what changed in `components.json`, the CSS and each component.
