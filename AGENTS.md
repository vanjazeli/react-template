# Project conventions

React + TypeScript + Vite, TanStack Router (file routes), TanStack Query, axios, MSW, Tailwind, shadcn/ui.

Every rule below is enforced by ESLint (custom rules in `eslint/`, config in `eslint.config.js`). **When you finish a change, run `npm run lint:check` and fix every error before you stop.** The error messages tell you exactly what to move or rename and where. Never disable a rule to make an error go away; if a rule seems wrong for the case, stop and ask.

Before committing: `npm run precommit` (prettier, eslint, tsc, knip for unused files, exports and dependencies, and the eslint rule tests). Run `npm run format:fix` and `npm run lint:fix` to fix import order, `import type` and formatting automatically.

## 1. Layers and dependency flow

```
src/common   → app-wide code: shared by top-level features, or infrastructure any feature can use
src/features → all product code, as a tree of features
src/routes   → TanStack Router file routes: thin, they only wire pages to URLs
src/setup    → app bootstrap: main.tsx, App.tsx, router, i18n, styles
```

Imports only flow one way: **common → features → routes → setup**. `common` imports nothing from the other three, `features` never imports `routes` or `setup`, and so on.

Imports are always absolute with the `@/` prefix: `@/common/…`, `@/features/…`. No relative imports (`./`, `../`), no `@common/…`. Never import from `@/common/components/ui` (raw shadcn output): move the component into an atomic folder first (see 4.1). Add shadcn components with `npm run ui:add <name>`; to update shadcn itself, follow `SHADCN.md`.

## 2. The feature tree

`src/features` is a tree. A folder inside a `features/` folder is one of two things:

- **Feature (domain)**: kebab-case, has its own `features/` folder. E.g. `home`, `monthly-summary`.
- **Unit**: PascalCase, no `features/` folder. A component that belongs to one feature. E.g. `HomePage`, `HomeHeader`.

A `features/` folder holds either child features or units, never both.

```
src/features/
  protected/                       feature
    index.ts                       optional: exposes the feature's own code (e.g. its layout)
    components/ consts/ hooks/ types/ utils/ api/   code shared by protected's children
    features/
      home/                        leaf feature (its features/ folder holds only units)
        index.ts                   export { HomePage } from '…/HomePage/HomePage'
        features/
          HomePage/                unit: the leaf's page, named <PascalFeatureName>Page
          HomeHeader/              unit
          (panels)/                group folder: only for organising, no meaning
            HomeSidePanel/
```

Rules:

- Every leaf feature has a page unit named after it (`home` → `HomePage`, `monthly-summary` → `MonthlySummaryPage`) and an `index.ts` that exports it: `export { HomePage } from '@/features/…/home/features/HomePage/HomePage'`.
- A feature's `index.ts` only contains named re-exports of that feature's own code. It never re-exports a child feature or files private to a component.
- **Only `routes/` and `setup/` import through a feature's `index.ts`**, and they import nothing else from `features/`. Inside `features/`, import files directly by their full path.
- Nobody imports a page except its feature's `index.ts`. If two pages share UI, make that UI its own component.
- No loose files directly in a `features/` folder or a group folder.
- Group folders are kebab-case in parentheses, e.g. `(side-panels)`, and are not nested. They are allowed in `features/`, `components/<atomic>/` and in `consts/`, `hooks/`, `types/`, `utils/`, `api/`.

## 3. Placement: code lives at the closest common ancestor of its users

Inside `src/features`, every piece of code sits at the **closest common ancestor (CCA)** of the places that use it. Not higher, not lower.

- Used by one unit only → inside that unit (`HomePage/HomePage.utils.ts`).
- Used by several units of the same feature → that feature's role folder (`home/utils/…`).
- Used by children of `protected` only → `protected/utils/…`.
- Used by two or more top-level features (e.g. `guest` and `protected`) → `src/common/…`.

A file may only be imported from inside its own subtree: a unit can use what its ancestors own, never what a sibling or cousin owns. When you need something a sibling owns, move it up to the CCA. The lint errors print the exact destination.

`src/common` is the exception: code there may be used by any number of features, even just one, and is never asked to move down. Use it for app-wide code (request client, MSW helpers, UI primitives, providers) and for code that two or more top-level features share. Feature-specific code starts in its feature, not in `common`.

## 4. Folder layouts

### 4.1 Components and units

```
X/
  X.tsx          the component (main file)
  X.hooks.ts     its hooks
  X.utils.ts     its helper functions
  X.consts.ts    its constants
  X.types.ts     its types (always holds XPropsT if X has props)
  api/           its requests (see 5)
```

Every file in the folder is named after the folder. Only create the files you need.

Shared components live in `components/` with an atomic folder in between, at every level (common, and any feature):

```
components/atoms/Badge/Badge.tsx
components/molecules/…   components/organisms/…   components/templates/…
```

Units (PascalCase folders in a leaf's `features/`) are components too but have no atomic folder.

`.hooks.ts`, `.utils.ts`, `.consts.ts`, `.types.ts` of a shared component are private: only files in that component's folder may import them. If other code needs one of them, move it to a role folder at the CCA. Units have no privacy, but the CCA rule (3) still applies.

**Adding a shadcn component.** `src/common/components/ui/` is a temporary, git-ignored install folder, not part of the project. Nothing may import from it (enforced by ESLint).

1. `npm run ui:add <name>` installs the component into `src/common/components/ui/` (pinned shadcn version, Base UI).
2. Move it into an atomic folder, e.g. `src/common/components/atoms/Button/`, and split it to follow the rules: `Button.tsx` with one component, variants (`cva`) in `Button.consts.ts` as `BUTTON_VARIANTS`, props in `Button.types.ts` as `ButtonPropsT`. Compound components (e.g. `Card` + `CardHeader`) become one folder per part.
3. Delete the file from `components/ui/` and add the component to the table in `SHADCN.md`.

### 4.2 Providers (common only)

`src/common/providers/XProvider/XProvider.tsx` (+ `XProvider.consts.ts` etc.), same layout as a component.

### 4.3 Role folders: `consts/`, `types/`, `utils/`, `hooks/`

Allowed in `src/common` and at every feature level.

**`consts/` and `types/` are flat** — one file per export, directly in the folder (or in a group folder):

```
consts/backendUrl.consts.ts          export const BACKEND_URL = …
types/ProviderProps.types.ts         export type ProviderPropsT = …
types/(dtos)/ImageDto.types.ts       export type ImageDtoT = …
```

**`utils/` and `hooks/` always get a folder named after the file**, which can also hold private helper files:

```
utils/createMswHandler/
  createMswHandler.utils.ts          export const createMswHandler = …   (main file)
  createMswHandler.types.ts          private helpers: only files in this folder may import them
  createMswHandler.consts.ts
hooks/useTimer/
  useTimer.hooks.ts                  export const useTimer = …
```

### 4.4 What else is allowed

`src/common` holds only `api/`, `components/`, `consts/`, `hooks/`, `providers/`, `types/`, `utils/`. A feature folder holds only those (except `providers/`) plus `features/` and `index.ts`.

## 5. API requests

Each request is an **operation** named `use<Method><Name>`, `<Method>` being one of `Get Post Put Patch Delete Head Options`. Each operation has its own folder inside an `api/` folder. `api/` can sit at any level: in a unit, a component, a feature or `src/common`. Place it by the CCA rule like everything else.

```
api/useGetOrders/
  useGetOrders.api.ts        the hook (required)
  useGetOrders.types.ts      DtoT / BodyT / ParamsT / Use…PropsT (public)
  useGetOrders.consts.ts     its URL, if only this operation uses it (private)
  useGetOrders.handler.ts    the MSW mock (private, loaded automatically)
  useGetOrders.utils.ts      private helpers
```

Rules:

- `.api.ts` exports exactly one hook. `Get`/`Head`/`Options` call `useQuery` (or `useInfiniteQuery`, `useSuspenseQuery`, `useSuspenseInfiniteQuery`); every other method calls `useMutation`.
- The URL is a `…_URL` constant. `requestClient.<method>(…)` takes that constant or a template that starts with it (`` `${ORDER_URL}/${id}` ``), never a string literal.
- `queryKey` is an array starting with the URL constant: `[ORDERS_URL, page]`.
- Types are named after the operation without `use`: `GetOrdersDtoT` (response), `PostOrderBodyT` (request body), `GetOrdersParamsT` (query params), and `UseGetOrdersPropsT` (the hook's props, never inline).
- **A `.api.ts` hook may only be called from a hooks file** (`X.hooks.ts` or a `hooks/` file), never from a component directly.
- A URL used by several operations (e.g. a mutation that invalidates a query) goes to their CCA, like any constant, e.g. the unit's `X.consts.ts`.
- `.handler.ts` exports only `handler`, built with `createMswHandler(…)` (or an array of them). Never import a handler; `MswProvider` loads every `*.handler.ts` automatically.

## 6. What each file may contain

| File          | Contains                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| `X.tsx`       | imports and exactly one `export const X = (props: XPropsT) => …`. Nothing else: no helpers, constants or types. |
| `.hooks.ts`   | exported `use…` functions that call at least one hook                                                           |
| `.utils.ts`   | camelCase functions (non-exported helpers allowed)                                                              |
| `.consts.ts`  | exported UPPER_CASE constants                                                                                   |
| `.types.ts`   | exported types ending in `T` and enums ending in `E`                                                            |
| `.api.ts`     | one exported operation hook                                                                                     |
| `.handler.ts` | `export const handler = createMswHandler(…)`                                                                    |
| `index.ts`    | named re-exports only (feature root only)                                                                       |

- **Files other code imports export exactly one thing, named after the file**: `utils/formatTime/formatTime.utils.ts` → `formatTime`, `hooks/useTimer/…` → `useTimer`, `consts/backendUrl.consts.ts` → `BACKEND_URL`, `types/User.types.ts` → `UserT` or `UserE`, `api/useGetOrders/useGetOrders.api.ts` → `useGetOrders`.
- **Private files may export several things**: a component's own `X.hooks/utils/consts/types.ts`, the helper files in a utils/hooks module folder, and an operation's `.types.ts`, `.consts.ts`, `.utils.ts`.
- No `export { … }` lists, no re-exports and no default exports outside a feature's `index.ts`. Declare and export in one statement.
- No top-level side effects (only imports and declarations).
- JSX is only allowed in a component main file `X.tsx`. A `.tsx` file without JSX must be renamed to `.ts` (this also applies to `routes/` and `setup/`).
- Props types are never inline: `export type BadgePropsT = {…}` in `Badge.types.ts`.

## 7. Naming

| What                             | Format                                                                       | Example                                                  |
| -------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| Feature folder                   | kebab-case                                                                   | `monthly-summary`                                        |
| Component / unit folder and file | PascalCase                                                                   | `HomeHeader/HomeHeader.tsx`                              |
| Group folder                     | (kebab-case)                                                                 | `(side-panels)`                                          |
| utils file / folder              | camelCase                                                                    | `formatTime/formatTime.utils.ts`                         |
| hooks file / folder              | useCamelCase                                                                 | `useTimer/useTimer.hooks.ts`                             |
| consts file                      | camelCase, export UPPER_SNAKE                                                | `backendUrl.consts.ts` → `BACKEND_URL`                   |
| types file                       | PascalCase, export `…T` / `…E`                                               | `User.types.ts` → `UserT`, `Status.types.ts` → `StatusE` |
| Operation                        | `use<Method><Name>`                                                          | `useGetOrders`, `usePostOrder`                           |
| Type alias / enum                | PascalCase + `T` / `E`                                                       | `OrderT`, `StatusE`                                      |
| Module-level constant            | UPPER_SNAKE (hardcoded values)                                               | `ORDERS_URL`                                             |
| Local variable                   | camelCase (PascalCase only for a component, e.g. `const Icon = ICONS[name]`) | `fullUrl`                                                |

Other code rules: `type` instead of `interface`, `Array<T>` instead of `T[]`, `import type` for type-only imports, no `React.*` namespace, no `FC`, `<></>` instead of `<Fragment>`, no `console`, template literals instead of string concatenation.

## 8. Recipes

### Add a page (new leaf feature)

1. Create `src/features/<parent…>/features/<feature>/features/<Feature>Page/<Feature>Page.tsx`.
2. Create the feature's `index.ts`: `export { <Feature>Page } from '@/features/…/<Feature>Page/<Feature>Page'`.
3. Create the route in `src/routes/` (a `.ts` file if it has no JSX):

```ts
import { createFileRoute } from '@tanstack/react-router'

import { OrdersPage } from '@/features/orders'

export const Route = createFileRoute('/orders')({
  component: OrdersPage,
})
```

`src/setup/routeTree.gen.ts` is generated by the dev server; never edit it.

### Add a component

Start it at the lowest level that uses it: a unit inside the leaf's `features/` if it belongs to one page, otherwise `components/<atomic>/X/` at the CCA. Put props in `X.types.ts` and logic in `X.hooks.ts`, and keep `X.tsx` to rendering.

### Full example: a page with a list, a query and a mutation

```
src/features/orders/
  index.ts
  types/Order.types.ts                       OrderT: used by OrdersList and the API types → feature level
  features/
    OrdersList/
      OrdersList.tsx
      OrdersList.types.ts
    OrdersPage/
      OrdersPage.tsx
      OrdersPage.hooks.ts
      OrdersPage.consts.ts                   ORDERS_URL: shared by both operations → their CCA
      api/
        useGetOrders/
          useGetOrders.api.ts
          useGetOrders.types.ts
          useGetOrders.handler.ts
        usePostOrder/
          usePostOrder.api.ts
          usePostOrder.types.ts
          usePostOrder.handler.ts
```

`index.ts`

```ts
export { OrdersPage } from '@/features/orders/features/OrdersPage/OrdersPage'
```

`types/Order.types.ts`

```ts
export type OrderT = {
  id: string
  total: number
}
```

`OrdersPage/OrdersPage.consts.ts`

```ts
export const ORDERS_URL = 'api/orders'
```

`OrdersPage/api/useGetOrders/useGetOrders.types.ts`

```ts
import type { OrderT } from '@/features/orders/types/Order.types'

export type GetOrdersDtoT = {
  items: Array<OrderT>
}

export type UseGetOrdersPropsT = {
  page: number
}
```

`OrdersPage/api/useGetOrders/useGetOrders.api.ts`

```ts
import { useQuery } from '@tanstack/react-query'

import { createRequestClient } from '@/common/utils/createRequestClient/createRequestClient.utils'

import type { GetOrdersDtoT, UseGetOrdersPropsT } from '@/features/orders/features/OrdersPage/api/useGetOrders/useGetOrders.types'
import { ORDERS_URL } from '@/features/orders/features/OrdersPage/OrdersPage.consts'

export const useGetOrders = ({ page }: UseGetOrdersPropsT) => {
  const { requestClient } = createRequestClient()

  return useQuery({
    queryKey: [ORDERS_URL, page],
    queryFn: async () => {
      const { data } = await requestClient.get<GetOrdersDtoT>(ORDERS_URL, { params: { page } })

      return data
    },
  })
}
```

`OrdersPage/api/useGetOrders/useGetOrders.handler.ts`

```ts
import { HttpResponse } from 'msw'

import { createMswHandler } from '@/common/utils/createMswHandler/createMswHandler.utils'

import type { GetOrdersDtoT } from '@/features/orders/features/OrdersPage/api/useGetOrders/useGetOrders.types'
import { ORDERS_URL } from '@/features/orders/features/OrdersPage/OrdersPage.consts'

export const handler = createMswHandler<GetOrdersDtoT>({
  url: ORDERS_URL,
  method: 'get',
  handler: () => HttpResponse.json({ items: [{ id: '1', total: 10 }] }),
})
```

`OrdersPage/api/usePostOrder/usePostOrder.types.ts`

```ts
import type { OrderT } from '@/features/orders/types/Order.types'

export type PostOrderBodyT = {
  total: number
}

export type PostOrderDtoT = OrderT
```

`OrdersPage/api/usePostOrder/usePostOrder.api.ts`

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { createRequestClient } from '@/common/utils/createRequestClient/createRequestClient.utils'

import type { PostOrderBodyT, PostOrderDtoT } from '@/features/orders/features/OrdersPage/api/usePostOrder/usePostOrder.types'
import { ORDERS_URL } from '@/features/orders/features/OrdersPage/OrdersPage.consts'

export const usePostOrder = () => {
  const { requestClient } = createRequestClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (body: PostOrderBodyT) => {
      const { data } = await requestClient.post<PostOrderDtoT>(ORDERS_URL, body)

      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [ORDERS_URL] }),
  })
}
```

`OrdersPage/api/usePostOrder/usePostOrder.handler.ts`

```ts
import { HttpResponse } from 'msw'

import { createMswHandler } from '@/common/utils/createMswHandler/createMswHandler.utils'

import type { PostOrderBodyT, PostOrderDtoT } from '@/features/orders/features/OrdersPage/api/usePostOrder/usePostOrder.types'
import { ORDERS_URL } from '@/features/orders/features/OrdersPage/OrdersPage.consts'

export const handler = createMswHandler<PostOrderDtoT, PostOrderBodyT>({
  url: ORDERS_URL,
  method: 'post',
  handler: async ({ request }) => {
    const body = await request.json()

    return HttpResponse.json({ id: crypto.randomUUID(), total: body.total })
  },
})
```

`OrdersPage/OrdersPage.hooks.ts` — the only place the operations are called

```ts
import { useGetOrders } from '@/features/orders/features/OrdersPage/api/useGetOrders/useGetOrders.api'
import { usePostOrder } from '@/features/orders/features/OrdersPage/api/usePostOrder/usePostOrder.api'

export const useOrdersPage = () => {
  const { data, isLoading } = useGetOrders({ page: 1 })
  const { mutate } = usePostOrder()

  const addOrder = () => mutate({ total: 10 })

  return { orders: data?.items ?? [], isLoading, addOrder }
}
```

`OrdersPage/OrdersPage.tsx`

```tsx
import { Typography } from '@/common/components/atoms/Typography/Typography'

import { OrdersList } from '@/features/orders/features/OrdersList/OrdersList'
import { useOrdersPage } from '@/features/orders/features/OrdersPage/OrdersPage.hooks'

export const OrdersPage = () => {
  const { orders, isLoading, addOrder } = useOrdersPage()

  if (isLoading) return <Typography>Loading…</Typography>

  return (
    <div>
      <OrdersList orders={orders} />
      <button onClick={addOrder}>Add order</button>
    </div>
  )
}
```

`OrdersList/OrdersList.types.ts` and `OrdersList/OrdersList.tsx`

```ts
import type { OrderT } from '@/features/orders/types/Order.types'

export type OrdersListPropsT = {
  orders: Array<OrderT>
}
```

```tsx
import type { OrdersListPropsT } from '@/features/orders/features/OrdersList/OrdersList.types'

export const OrdersList = ({ orders }: OrdersListPropsT) => {
  return (
    <ul>
      {orders.map(order => (
        <li key={order.id}>{order.total}</li>
      ))}
    </ul>
  )
}
```
