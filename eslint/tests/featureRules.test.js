import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'

import tsParser from '@typescript-eslint/parser'
import { Linter } from 'eslint'

import { customRules } from '../index.js'

const HOME = 'src/features/protected/features/home/features'
const HOME_PAGE = `${HOME}/HomePage/HomePage.tsx`
const PROFILE_PAGE = 'src/features/protected/features/profile/features/ProfilePage/ProfilePage.tsx'
const LOGIN_PAGE = 'src/features/guest/features/login/features/LoginPage/LoginPage.tsx'
const FORMAT_TIME = 'src/features/protected/utils/formatTime/formatTime.utils.ts'

const HOME_INDEX = 'src/features/protected/features/home/index.ts'

const leafIndex = (feature, page) => `export { ${page} } from '@/features/${feature}/features/${page}/${page}'\n`

const BASE_TREE = {
  [HOME_PAGE]: 'export const HomePage = () => null\n',
  [HOME_INDEX]: leafIndex('protected/features/home', 'HomePage'),
  [PROFILE_PAGE]: 'export const ProfilePage = () => null\n',
  'src/features/protected/features/profile/index.ts': leafIndex('protected/features/profile', 'ProfilePage'),
  [LOGIN_PAGE]: 'export const LoginPage = () => null\n',
  'src/features/guest/features/login/index.ts': leafIndex('guest/features/login', 'LoginPage'),
}

const component = (name, imports = []) =>
  `${imports.map(([names, from]) => `import { ${names} } from '${from}'\n`).join('')}\nexport const ${name} = () => null\n`

const FEATURE_RULES = {
  'custom-rules/feature-barrels': 'error',
  'custom-rules/feature-boundaries': 'error',
  'custom-rules/feature-placement': 'error',
  'custom-rules/feature-structure': 'error',
  'custom-rules/features-barrel-file-enforcement': 'error',
}

const createProject = (files, rules = FEATURE_RULES) => {
  const root = mkdtempSync(join(tmpdir(), 'feature-rules-'))
  const tree = { ...BASE_TREE, ...files }
  for (const [path, content] of Object.entries(tree)) {
    if (content === null) continue
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  const linter = new Linter({ cwd: root })
  const config = [
    {
      files: ['**/*.ts', '**/*.tsx'],
      languageOptions: { parser: tsParser },
      plugins: { 'custom-rules': customRules },
      settings: { features: { srcDir: join(root, 'src') } },
      rules,
    },
  ]
  return (path, code = tree[path]) =>
    linter.verify(code, config, { filename: join(root, path) }).map(({ ruleId, message }) => `${ruleId}: ${message}`)
}

describe('feature-placement: code defined higher than where it is used', () => {
  it('example 1: a util used by one page moves into that page', () => {
    const lint = createProject({
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [HOME_PAGE]: component('HomePage', [['formatTime', '@/features/protected/utils/formatTime/formatTime.utils']]),
    })
    assert.deepEqual(lint(FORMAT_TIME), [
      'custom-rules/feature-placement: formatTime.utils.ts lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
    assert.deepEqual(lint(HOME_PAGE), [])
  })

  it('example 2: a util used by two nested pages moves to their closest common feature', () => {
    const lint = createProject({
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [HOME_PAGE]: null,
      [HOME_INDEX]: null,
      [`${HOME}/home-main/features/HomeMainPage/HomeMainPage.tsx`]: component('HomeMainPage', [
        ['formatTime', '@/features/protected/utils/formatTime/formatTime.utils'],
      ]),
      [`${HOME}/home-side/features/HomeSidePage/HomeSidePage.tsx`]: component('HomeSidePage', [
        ['formatTime', '@/features/protected/utils/formatTime/formatTime.utils'],
      ]),
    })
    assert.deepEqual(lint(FORMAT_TIME), [
      'custom-rules/feature-placement: formatTime.utils.ts lives in "protected" but is only used under "protected/home" (by HomeMainPage.tsx, HomeSidePage.tsx) → move it to src/features/protected/features/home/utils/formatTime/',
    ])
  })

  it('exports used in different places are split', () => {
    const lint = createProject({
      [FORMAT_TIME]:
        'export const formatTime = (date: Date) => date.toISOString()\nexport const formatDate = (date: Date) => date.toDateString()\n',
      [HOME_PAGE]: component('HomePage', [['formatTime', '@/features/protected/utils/formatTime/formatTime.utils']]),
      [PROFILE_PAGE]: component('ProfilePage', [['formatDate', '@/features/protected/utils/formatTime/formatTime.utils']]),
    })
    assert.deepEqual(lint(FORMAT_TIME), [
      'custom-rules/feature-placement: "formatTime" lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → split it out of formatTime.utils.ts into src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
      'custom-rules/feature-placement: "formatDate" lives in "protected" but is only used under "protected/profile/ProfilePage" (by ProfilePage.tsx) → split it out of formatTime.utils.ts into src/features/protected/features/profile/features/ProfilePage/ProfilePage.utils.ts',
    ])
  })

  it('a chain of helpers is reported in one run', () => {
    const lint = createProject({
      'src/features/protected/utils/a/a.utils.ts': 'export const a = 1\n',
      'src/features/protected/utils/b/b.utils.ts': "import { a } from '@/features/protected/utils/a/a.utils'\n\nexport const b = a + 1\n",
      [HOME_PAGE]: component('HomePage', [['b', '@/features/protected/utils/b/b.utils']]),
    })
    assert.deepEqual(lint('src/features/protected/utils/b/b.utils.ts'), [
      'custom-rules/feature-placement: b.utils.ts lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
    assert.deepEqual(lint('src/features/protected/utils/a/a.utils.ts'), [
      'custom-rules/feature-placement: a.utils.ts lives in "protected" but is only used under "protected/home/HomePage" (by b.utils.ts) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
  })

  it('type-only imports count, and types files keep their role', () => {
    const lint = createProject({
      'src/features/protected/types/user.types.ts': 'export type UserT = { id: string }\n',
      [HOME_PAGE]:
        "import type { UserT } from '@/features/protected/types/user.types'\n\nexport const HomePage = (user: UserT) => user.id\n",
    })
    assert.deepEqual(lint('src/features/protected/types/user.types.ts'), [
      'custom-rules/feature-placement: user.types.ts lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.types.ts',
    ])
  })

  it('a component never moves into another component, only into the feature holding it', () => {
    const lint = createProject({
      'src/features/protected/components/atoms/Badge/Badge.tsx': 'export const Badge = () => null\n',
      [HOME_PAGE]: component('HomePage', [['Badge', '@/features/protected/components/atoms/Badge/Badge']]),
    })
    assert.deepEqual(lint('src/features/protected/components/atoms/Badge/Badge.tsx'), [
      'custom-rules/feature-placement: Badge.tsx lives in "protected" but is only used under "protected/home" (by HomePage.tsx) → move it to src/features/protected/features/home/components/atoms/Badge/',
    ])
  })

  it('code that is already in the right place, entries, indexes and unused code are not reported', () => {
    const lint = createProject({
      [`${HOME}/HomePage/HomePage.utils.ts`]: 'export const homeOnly = () => 1\n',
      [HOME_PAGE]: component('HomePage', [
        ['homeOnly', '@/features/protected/features/home/features/HomePage/HomePage.utils'],
        ['formatTime', '@/features/protected/utils/formatTime/formatTime.utils'],
      ]),
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [PROFILE_PAGE]: component('ProfilePage', [['formatTime', '@/features/protected/utils/formatTime/formatTime.utils']]),
      'src/features/protected/utils/unused/unused.utils.ts': 'export const unused = 1\n',
      'src/features/protected/features/home/index.ts':
        "export { HomePage } from '@/features/protected/features/home/features/HomePage/HomePage'\n",
    })
    for (const path of [
      `${HOME}/HomePage/HomePage.utils.ts`,
      HOME_PAGE,
      FORMAT_TIME,
      'src/features/protected/utils/unused/unused.utils.ts',
      'src/features/protected/features/home/index.ts',
    ]) {
      assert.deepEqual(lint(path), [], path)
    }
  })
})

describe('feature-placement in common', () => {
  const lint = createProject({
    'src/common/utils/formatPrice/formatPrice.utils.ts': 'export const formatPrice = (value: number) => `${value} EUR`\n',
    'src/common/utils/formatDate/formatDate.utils.ts': 'export const formatDate = (date: Date) => date.toDateString()\n',
    'src/common/utils/unused/unused.utils.ts': 'export const unused = 1\n',
    'src/common/utils/requestClient/requestClient.utils.ts':
      '/* eslint-disable custom-rules/feature-placement -- global by design */\nexport const requestClient = () => null\n',
    'src/common/utils/cn/cn.utils.ts': 'export const cn = (...names: Array<string>) => names.join(" ")\n',
    'src/common/components/atoms/Badge/Badge.tsx':
      "import { cn } from '@/common/utils/cn/cn.utils'\n\nexport const Badge = () => cn('a')\n",
    [HOME_PAGE]: component('HomePage', [
      ['formatPrice', '@/common/utils/formatPrice/formatPrice.utils'],
      ['formatDate', '@/common/utils/formatDate/formatDate.utils'],
      ['requestClient', '@/common/utils/requestClient/requestClient.utils'],
      ['Badge', '@/common/components/atoms/Badge/Badge'],
    ]),
    [LOGIN_PAGE]: component('LoginPage', [['formatDate', '@/common/utils/formatDate/formatDate.utils']]),
  })

  it('a util used by only one top-level feature is reported', () => {
    assert.deepEqual(lint('src/common/utils/formatPrice/formatPrice.utils.ts'), [
      'custom-rules/feature-placement: formatPrice.utils.ts lives in "common" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
  })

  it('shared across top-level features, used inside common, unused, global by design, or a component: not reported', () => {
    for (const path of [
      'src/common/utils/formatDate/formatDate.utils.ts',
      'src/common/utils/cn/cn.utils.ts',
      'src/common/utils/unused/unused.utils.ts',
      'src/common/utils/requestClient/requestClient.utils.ts',
      'src/common/components/atoms/Badge/Badge.tsx',
    ]) {
      assert.deepEqual(lint(path), [], path)
    }
  })
})

describe('feature-boundaries: code used outside its own subtree', () => {
  it('sharing across top-level features points to common', () => {
    const lint = createProject({
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [HOME_PAGE]: component('HomePage', [['formatTime', '@/features/protected/utils/formatTime/formatTime.utils']]),
      [LOGIN_PAGE]: component('LoginPage', [['formatTime', '@/features/protected/utils/formatTime/formatTime.utils']]),
    })
    assert.deepEqual(lint(LOGIN_PAGE), [
      'custom-rules/feature-boundaries: "guest/login/LoginPage" can\'t import formatTime.utils.ts from "protected", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, LoginPage.tsx) is "common" → move it to src/common/utils/formatTime/',
    ])
    assert.deepEqual(lint(FORMAT_TIME), [])
  })

  it('a sibling component may render another one, but not use its private files', () => {
    const lint = createProject({
      [`${HOME}/HomePage/HomePage.utils.ts`]: 'export const homeOnly = () => 1\n',
      [`${HOME}/HomeHeader/HomeHeader.tsx`]: component('HomeHeader', [
        ['homeOnly', '@/features/protected/features/home/features/HomePage/HomePage.utils'],
      ]),
      [HOME_PAGE]: component('HomePage', [
        ['HomeHeader', '@/features/protected/features/home/features/HomeHeader/HomeHeader'],
        ['homeOnly', '@/features/protected/features/home/features/HomePage/HomePage.utils'],
      ]),
    })
    assert.deepEqual(lint(HOME_PAGE), [])
    assert.deepEqual(lint(`${HOME}/HomeHeader/HomeHeader.tsx`), [
      'custom-rules/feature-boundaries: "protected/home/HomeHeader" can\'t import HomePage.utils.ts from "protected/home/HomePage", which is not one of its ancestors. Closest common ancestor of its users (HomeHeader.tsx, HomePage.tsx) is "protected/home" → move it to src/features/protected/features/home/utils/homeOnly/homeOnly.utils.ts',
    ])
  })

  it('a component used by a sibling feature moves to their common feature as a folder', () => {
    const lint = createProject({
      [`${HOME}/HomeHeader/HomeHeader.tsx`]: 'export const HomeHeader = () => null\n',
      [HOME_PAGE]: component('HomePage', [['HomeHeader', '@/features/protected/features/home/features/HomeHeader/HomeHeader']]),
      [PROFILE_PAGE]: component('ProfilePage', [['HomeHeader', '@/features/protected/features/home/features/HomeHeader/HomeHeader']]),
    })
    assert.deepEqual(lint(PROFILE_PAGE), [
      'custom-rules/feature-boundaries: "protected/profile/ProfilePage" can\'t import HomeHeader.tsx from "protected/home", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, ProfilePage.tsx) is "protected" → move it to src/features/protected/components/<atoms|molecules|organisms|templates>/HomeHeader/',
    ])
  })

  it('re-exports and import() are checked too, including unsaved editor text', () => {
    const lint = createProject({
      [`${HOME}/HomePage/HomePage.utils.ts`]: 'export const homeOnly = () => 1\n',
      [HOME_PAGE]: component('HomePage', [['homeOnly', '@/features/protected/features/home/features/HomePage/HomePage.utils']]),
      'src/features/protected/features/profile/index.ts':
        "export { homeOnly } from '@/features/protected/features/home/features/HomePage/HomePage.utils'\n",
    })
    assert.deepEqual(lint('src/features/protected/features/profile/index.ts'), [
      'custom-rules/feature-barrels: The index.ts of "protected/profile" can\'t re-export "@/features/protected/features/home/features/HomePage/HomePage.utils": it is outside this feature. A feature only exposes its own code.',
      'custom-rules/feature-barrels: The index.ts of leaf feature "protected/profile" must export its page: export { ProfilePage } from \'@/features/protected/features/profile/features/ProfilePage/ProfilePage\'',
    ])
    const unsaved = "export const ProfilePage = () => import('@/features/protected/features/home/features/HomePage/HomePage.utils')\n"
    assert.deepEqual(lint(PROFILE_PAGE, unsaved), [
      `custom-rules/feature-boundaries: "protected/profile/ProfilePage" can't import HomePage.utils.ts from "protected/home/HomePage", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, ProfilePage.tsx, index.ts) is "protected" → move it to src/features/protected/utils/homeOnly/homeOnly.utils.ts`,
    ])
  })
})

describe('features-barrel-file-enforcement', () => {
  it('routes cannot bypass index.ts with re-exports or import(), and get pointed to the closest feature', () => {
    const lint = createProject({
      'src/routes/lazy.tsx':
        "export { HomePage } from '@/features/protected/features/home/features/HomePage/HomePage'\nexport const load = () => import('@/features/protected/features/home/features/HomePage/HomePage')\n",
    })
    const message =
      'custom-rules/features-barrel-file-enforcement: Import "@/features/protected/features/home/features/HomePage/HomePage" must go through a feature\'s index.ts (closest one: "@/features/protected/features/home").'
    assert.deepEqual(lint('src/routes/lazy.tsx'), [message, message])
  })

  it("only a feature's own index.ts counts, not a barrel inside a component folder", () => {
    const lint = createProject({
      [`${HOME}/HomePanel/HomePanel.tsx`]: 'export const HomePanel = () => null\n',
      [`${HOME}/HomePanel/index.ts`]: "export { HomePanel } from '@/features/protected/features/home/features/HomePanel/HomePanel'\n",
      'src/routes/home.tsx': component('Route', [
        ['HomePage', '@/features/protected/features/home'],
        ['HomePanel', '@/features/protected/features/home/features/HomePanel'],
      ]),
    })
    assert.deepEqual(lint('src/routes/home.tsx'), [
      'custom-rules/features-barrel-file-enforcement: Import "@/features/protected/features/home/features/HomePanel" must go through a feature\'s index.ts (closest one: "@/features/protected/features/home").',
    ])
  })
})

describe('feature-structure', () => {
  const cases = [
    [
      'a features/ folder mixing features and components',
      {
        [HOME_PAGE]: null,
        [`${HOME}/home-main/features/HomeMainPage/HomeMainPage.tsx`]: 'export const HomeMainPage = () => null\n',
        [`${HOME}/HomeShared/HomeShared.tsx`]: 'export const HomeShared = () => null\n',
      },
      `${HOME}/HomeShared/HomeShared.tsx`,
      'custom-rules/feature-structure: src/features/protected/features/home/features mixes features (home-main) with component folders (HomeShared). A features/ folder holds either child features or the components of one leaf feature, not both.',
    ],
    [
      'a kebab-case folder without features/',
      { [`${HOME}/home-side/HomeSidePage.tsx`]: 'export const HomeSidePage = () => null\n' },
      `${HOME}/home-side/HomeSidePage.tsx`,
      'custom-rules/feature-structure: "home-side" has no features/ folder, so it is a component folder, and component folders must be PascalCase. If it is meant to be a feature, give it a features/ folder.',
    ],
    [
      'a PascalCase feature',
      {
        'src/features/protected/features/Settings/features/SettingsPage/SettingsPage.tsx': 'export const SettingsPage = () => null\n',
        'src/features/protected/features/Settings/index.ts': leafIndex('protected/features/Settings', 'SettingsPage'),
      },
      'src/features/protected/features/Settings/features/SettingsPage/SettingsPage.tsx',
      'custom-rules/feature-structure: "Settings" has a features/ folder, so it is a feature, and feature folders must be kebab-case.',
    ],
    [
      'a loose file in a features/ folder',
      { 'src/features/protected/features/helpers.ts': 'export const helper = 1\n' },
      'src/features/protected/features/helpers.ts',
      "custom-rules/feature-structure: Files can't sit directly in a features/ folder (src/features/protected/features). Put this file in a feature folder (kebab-case, with its own features/) or in a component folder (PascalCase).",
    ],
    [
      'a top-level folder that is not a feature',
      { 'src/features/Dashboard/Dashboard.tsx': 'export const Dashboard = () => null\n' },
      'src/features/Dashboard/Dashboard.tsx',
      'custom-rules/feature-structure: "Dashboard" sits directly in src/features, so it must be a feature: kebab-case, with its own features/ folder.',
    ],
  ]

  for (const [name, files, path, message] of cases) {
    it(name, () => assert.deepEqual(createProject(files)(path), [message]))
  }

  it('the documented structure passes', () => {
    const lint = createProject({ [HOME_PAGE]: 'export const HomePage = () => null\n' })
    for (const path of [HOME_PAGE, PROFILE_PAGE, LOGIN_PAGE]) assert.deepEqual(lint(path), [], path)
  })
})

describe('feature-barrels: what a feature exposes', () => {
  const HOME_PANEL = `${HOME}/HomePanel/HomePanel.tsx`
  const HOME_DIR = 'src/features/protected/features/home'
  const PROTECTED_INDEX = 'src/features/protected/index.ts'
  const pageExport = "export { HomePage } from '@/features/protected/features/home/features/HomePage/HomePage'"

  it("a leaf's index.ts exports its page and anything else from inside the leaf", () => {
    const lint = createProject({
      [`${HOME_DIR}/components/templates/HomeLayout/HomeLayout.tsx`]: 'export const HomeLayout = () => null\n',
      [`${HOME_DIR}/utils/homeLoader/homeLoader.utils.ts`]: 'export const homeLoader = () => null\n',
      [`${HOME_DIR}/types/homeSearch.types.ts`]: 'export type HomeSearchT = { tab: string }\n',
      [HOME_INDEX]: [
        pageExport,
        "export { HomeLayout } from '@/features/protected/features/home/components/templates/HomeLayout/HomeLayout'",
        "export { homeLoader } from '@/features/protected/features/home/utils/homeLoader/homeLoader.utils'",
        "export type { HomeSearchT } from '@/features/protected/features/home/types/homeSearch.types'",
        '',
      ].join('\n'),
      'src/routes/home.tsx': component('Route', [['HomeLayout, HomePage, homeLoader', '@/features/protected/features/home']]),
    })
    for (const path of [
      HOME_INDEX,
      'src/routes/home.tsx',
      `${HOME_DIR}/components/templates/HomeLayout/HomeLayout.tsx`,
      `${HOME_DIR}/utils/homeLoader/homeLoader.utils.ts`,
    ]) {
      assert.deepEqual(lint(path), [], path)
    }
  })

  it('export *, code in index.ts and re-exports from outside the feature are reported', () => {
    const lint = createProject({
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [HOME_INDEX]: [
        pageExport,
        "export * from '@/features/protected/features/home/features/HomePage/HomePage'",
        'export const version = 1',
        "export { formatTime } from '@/features/protected/utils/formatTime/formatTime.utils'",
        "export { useState } from 'react'",
        '',
      ].join('\n'),
    })
    const onlyReExports =
      "custom-rules/feature-barrels: The index.ts of \"protected/home\" may only contain named re-exports (export { … } from '…') of the feature's own code."
    const outside = source =>
      `custom-rules/feature-barrels: The index.ts of "protected/home" can't re-export "${source}": it is outside this feature. A feature only exposes its own code.`
    assert.deepEqual(lint(HOME_INDEX), [
      onlyReExports,
      onlyReExports,
      outside('@/features/protected/utils/formatTime/formatTime.utils'),
      outside('react'),
    ])
  })

  it("a leaf's index.ts must export its page under its own name", () => {
    const message =
      'custom-rules/feature-barrels: The index.ts of leaf feature "protected/home" must export its page: export { HomePage } from \'@/features/protected/features/home/features/HomePage/HomePage\''
    const lint = createProject({})
    assert.deepEqual(lint(HOME_INDEX, ''), [message])
    assert.deepEqual(
      lint(HOME_INDEX, "export { HomePage as Home } from '@/features/protected/features/home/features/HomePage/HomePage'\n"),
      [message]
    )
  })

  it("a component's private files stay private, even for index.ts", () => {
    const lint = createProject({
      [`${HOME}/HomePage/HomePage.consts.ts`]: "export const HOME_QUERY = 'home'\n",
      [HOME_INDEX]: `${pageExport}\nexport { HOME_QUERY } from '@/features/protected/features/home/features/HomePage/HomePage.consts'\n`,
    })
    assert.deepEqual(lint(HOME_INDEX), [
      'custom-rules/feature-barrels: The index.ts of "protected/home" can\'t re-export "@/features/protected/features/home/features/HomePage/HomePage.consts": it is private to the component "HomePage". To expose it, move it to the feature\'s level: src/features/protected/features/home/consts/homeQuery.consts.ts',
    ])
  })

  it('a leaf without an index.ts is reported on its page', () => {
    assert.deepEqual(createProject({ [HOME_INDEX]: null })(HOME_PAGE), [
      'custom-rules/feature-barrels: Leaf feature "protected/home" needs an index.ts containing: export { HomePage } from \'@/features/protected/features/home/features/HomePage/HomePage\'',
    ])
  })

  it("a parent feature's index.ts exports its own code, e.g. a layout for all of its pages", () => {
    const layout = 'src/features/protected/components/templates/ProtectedLayout/ProtectedLayout.tsx'
    const lint = createProject({
      [layout]: 'export const ProtectedLayout = () => null\n',
      [PROTECTED_INDEX]: "export { ProtectedLayout } from '@/features/protected/components/templates/ProtectedLayout/ProtectedLayout'\n",
      'src/routes/_protected.tsx': component('Route', [['ProtectedLayout', '@/features/protected']]),
    })
    for (const path of [PROTECTED_INDEX, layout, 'src/routes/_protected.tsx']) assert.deepEqual(lint(path), [], path)
  })

  it("a parent feature's index.ts can't re-export its children's code, and can't be empty", () => {
    const lint = createProject({
      [`${HOME_DIR}/components/templates/HomeLayout/HomeLayout.tsx`]: 'export const HomeLayout = () => null\n',
      [PROTECTED_INDEX]: [
        "export { HomePage } from '@/features/protected/features/home'",
        "export { HomeLayout } from '@/features/protected/features/home/components/templates/HomeLayout/HomeLayout'",
        '',
      ].join('\n'),
    })
    const child = source =>
      `custom-rules/feature-barrels: The index.ts of "protected" can't re-export "${source}": it belongs to the child feature "protected/home". Export it from that feature's own index.ts.`
    assert.deepEqual(lint(PROTECTED_INDEX), [
      child('@/features/protected/features/home'),
      child('@/features/protected/features/home/components/templates/HomeLayout/HomeLayout'),
    ])
    assert.deepEqual(lint(PROTECTED_INDEX, ''), [
      'custom-rules/feature-barrels: The index.ts of "protected" exports nothing. Remove it, or use it to export the feature\'s own code (e.g. its layout).',
    ])
  })

  it('a page is imported only by its own index.ts', () => {
    const lint = createProject({
      [HOME_PANEL]: component('HomePanel', [['HomePage', '@/features/protected/features/home/features/HomePage/HomePage']]),
      [PROFILE_PAGE]: component('ProfilePage', [['HomePage', '@/features/protected/features/home/features/HomePage/HomePage']]),
    })
    const message = consumer =>
      `custom-rules/feature-boundaries: "${consumer}" can't import HomePage: it is the entry point of "protected/home", and only that feature's index.ts may import it. Shared parts of a page belong in their own component.`
    assert.deepEqual(lint(HOME_PANEL), [message('protected/home/HomePanel')])
    assert.deepEqual(lint(PROFILE_PAGE), [message('protected/profile/ProfilePage')])
  })

  it("a feature's index.ts is only for routes and setup", () => {
    const lint = createProject({
      [LOGIN_PAGE]: component('LoginPage', [['HomePage', '@/features/protected/features/home']]),
      'src/routes/home.tsx': component('Route', [['HomePage', '@/features/protected/features/home']]),
    })
    assert.deepEqual(lint('src/routes/home.tsx'), [])
    assert.deepEqual(lint(LOGIN_PAGE), [
      'custom-rules/feature-boundaries: "guest/login/LoginPage" can\'t import feature "protected/home" through its index.ts. A feature\'s index.ts is only for routes and setup.',
    ])
  })
})

describe('group folders: (name) only organizes, it is not a level', () => {
  const PANEL = `${HOME}/(panels)/HomePanel/HomePanel.tsx`

  it('a component in a group is still a sibling of the page', () => {
    const lint = createProject({
      [PANEL]: 'export const HomePanel = () => null\n',
      [HOME_PAGE]: component('HomePage', [['HomePanel', '@/features/protected/features/home/features/(panels)/HomePanel/HomePanel']]),
    })
    assert.deepEqual(lint(PANEL), [])
    assert.deepEqual(lint(HOME_PAGE), [])
  })

  it('placement suggestions keep the group in the path', () => {
    const lint = createProject({
      [PANEL]: component('HomePanel', [['panelWidth', '@/features/protected/utils/panelWidth/panelWidth.utils']]),
      'src/features/protected/utils/panelWidth/panelWidth.utils.ts': 'export const panelWidth = () => 1\n',
      [`${HOME}/(panels)/HomePanel/HomePanel.consts.ts`]: 'export const PANEL_SIZE = 1\n',
      [HOME_PAGE]: component('HomePage', [
        ['PANEL_SIZE', '@/features/protected/features/home/features/(panels)/HomePanel/HomePanel.consts'],
      ]),
    })
    assert.deepEqual(lint('src/features/protected/utils/panelWidth/panelWidth.utils.ts'), [
      'custom-rules/feature-placement: panelWidth.utils.ts lives in "protected" but is only used under "protected/home/HomePanel" (by HomePanel.tsx) → move it to src/features/protected/features/home/features/(panels)/HomePanel/HomePanel.utils.ts',
    ])
    assert.deepEqual(lint(HOME_PAGE), [
      'custom-rules/feature-boundaries: "protected/home/HomePage" can\'t import HomePanel.consts.ts from "protected/home/HomePanel", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx) is "protected/home/HomePage" → move it to src/features/protected/features/home/features/HomePage/HomePage.consts.ts',
    ])
  })

  it('the page and child features can sit in groups too', () => {
    const settings = 'src/features/protected/features/(account)/settings'
    const lint = createProject({
      [HOME_PAGE]: null,
      [`${HOME}/(pages)/HomePage/HomePage.tsx`]: 'export const HomePage = () => null\n',
      [HOME_INDEX]: "export { HomePage } from '@/features/protected/features/home/features/(pages)/HomePage/HomePage'\n",
      [`${settings}/features/SettingsPage/SettingsPage.tsx`]: 'export const SettingsPage = () => null\n',
      [`${settings}/index.ts`]: leafIndex('protected/features/(account)/settings', 'SettingsPage'),
    })
    for (const path of [
      HOME_INDEX,
      `${HOME}/(pages)/HomePage/HomePage.tsx`,
      `${settings}/index.ts`,
      `${settings}/features/SettingsPage/SettingsPage.tsx`,
    ]) {
      assert.deepEqual(lint(path), [], path)
    }
  })
})

describe('feature-structure: pages, barrels and groups', () => {
  const cases = [
    [
      'a leaf without <Name>Page',
      { [HOME_PAGE]: null, [`${HOME}/HomePanel/HomePanel.tsx`]: 'export const HomePanel = () => null\n' },
      `${HOME}/HomePanel/HomePanel.tsx`,
      'custom-rules/feature-structure: Leaf feature "protected/home" has no HomePage. Every leaf has one entry component named after the feature: src/features/protected/features/home/features/HomePage/HomePage.tsx',
    ],
    [
      'an index.ts inside a component folder',
      {
        [`${HOME}/HomePanel/HomePanel.tsx`]: 'export const HomePanel = () => null\n',
        [`${HOME}/HomePanel/index.ts`]: "export { HomePanel } from '@/features/protected/features/home/features/HomePanel/HomePanel'\n",
      },
      `${HOME}/HomePanel/index.ts`,
      'custom-rules/feature-structure: index.ts is only allowed at the root of a feature. Import components from their main file (e.g. HomePanel/HomePanel.tsx), not through a barrel.',
    ],
    [
      'a group that is not kebab-case',
      { [`${HOME}/(Panels)/HomePanel/HomePanel.tsx`]: 'export const HomePanel = () => null\n' },
      `${HOME}/(Panels)/HomePanel/HomePanel.tsx`,
      'custom-rules/feature-structure: Group folder "(Panels)" must be kebab-case inside parentheses, e.g. "(side-panels)".',
    ],
    [
      'a group inside a group',
      { [`${HOME}/(panels)/(side)/HomePanel/HomePanel.tsx`]: 'export const HomePanel = () => null\n' },
      `${HOME}/(panels)/(side)/HomePanel/HomePanel.tsx`,
      'custom-rules/feature-structure: Group folder "(side)" is inside another group. Groups only sit directly in a features/ folder and can\'t be nested.',
    ],
    [
      'a loose file in a group',
      { [`${HOME}/(panels)/helpers.ts`]: 'export const helper = () => 1\n' },
      `${HOME}/(panels)/helpers.ts`,
      "custom-rules/feature-structure: Files can't sit directly in a group folder (src/features/protected/features/home/features/(panels)). Put this file in a component or feature folder inside the group.",
    ],
  ]

  for (const [name, files, path, message] of cases) {
    it(name, () => assert.deepEqual(createProject(files)(path), [message]))
  }
})

describe('file-structure: folder and file names', () => {
  const lintFiles = files => createProject(files, { 'custom-rules/file-structure': 'error' })
  const view = name => `export const ${name} = () => <div />\n`
  const PAGE_DIR = `${HOME}/HomePage`

  it('the expected layout passes', () => {
    const files = {
      [HOME_PAGE]: view('HomePage'),
      [`${PAGE_DIR}/HomePage.hooks.ts`]: 'export const useHomePage = () => null\n',
      [`${PAGE_DIR}/api/useGetHome/useGetHome.api.ts`]: 'export const useGetHome = () => null\n',
      'src/features/protected/components/atoms/(badges)/Badge/Badge.tsx': view('Badge'),
      'src/features/protected/components/atoms/Badge/Badge.types.ts': 'export type BadgePropsT = {}\n',
      'src/features/protected/utils/formatTime/formatTime.utils.ts': 'export const formatTime = () => null\n',
      'src/features/protected/hooks/useTimer/useTimer.hooks.ts': 'export const useTimer = () => null\n',
      'src/features/protected/types/(user)/User.types.ts': 'export type UserT = {}\n',
      'src/common/providers/MswProvider/MswProvider.ts': 'export const MswProvider = () => null\n',
      'src/common/consts/endpoints.consts.ts': 'export const ENDPOINTS = {}\n',
      'src/common/utils/(time)/relativeTime/relativeTime.utils.ts': "import { UNITS } from './relativeTime.consts'\n",
      'src/common/utils/(time)/relativeTime/relativeTime.consts.ts': 'export const UNITS = []\n',
    }
    const lint = lintFiles(files)
    for (const path of Object.keys(files)) assert.deepEqual(lint(path), [], path)
  })

  it('.tsx without JSX and JSX outside a component main file', () => {
    const lint = lintFiles({
      [HOME_PAGE]: 'export const HomePage = () => null\n',
      [`${PAGE_DIR}/HomePage.utils.tsx`]: 'export const render = () => <div />\n',
      [`${PAGE_DIR}/api/useGetHome.api.ts`]: 'export const useGetHome = () => null\n',
    })
    assert.deepEqual(lint(HOME_PAGE), ['custom-rules/file-structure: HomePage.tsx has no JSX → rename it to .ts.'])
    assert.deepEqual(lint(`${PAGE_DIR}/HomePage.utils.tsx`), [
      'custom-rules/file-structure: A component folder only holds HomePage.tsx, HomePage.hooks.ts, HomePage.utils.ts, HomePage.consts.ts, HomePage.types.ts, api/. Every file is named after the folder "HomePage".',
    ])
    assert.deepEqual(lint(`${PAGE_DIR}/api/useGetHome.api.ts`), [
      'custom-rules/file-structure: Operations live in a folder named after them: api/useGetHome/useGetHome.api.ts, where <Method> is one of Get|Post|Put|Patch|Delete|Head|Options.',
    ])
  })

  it('wrong entries in common, features and components/', () => {
    const lint = lintFiles({
      'src/common/helpers/a.utils.ts': '',
      'src/common/a.utils.ts': '',
      'src/features/protected/lib/a.utils.ts': '',
      'src/features/protected/components/Badge/Badge.tsx': view('Badge'),
      'src/common/components/atoms/badge/badge.tsx': view('badge'),
      'src/common/components/atoms/Badge/Badge.styles.ts': '',
    })
    assert.deepEqual(lint('src/common/helpers/a.utils.ts'), [
      'custom-rules/file-structure: "helpers" is not allowed in src/common. Only api/, components/, providers/, consts/, hooks/, types/ and utils/ are.',
    ])
    assert.deepEqual(lint('src/common/a.utils.ts'), [
      "custom-rules/file-structure: Files can't sit directly in src/common. Put it in api/, components/, providers/, consts/, hooks/, types/ or utils/.",
    ])
    assert.deepEqual(lint('src/features/protected/lib/a.utils.ts'), [
      'custom-rules/file-structure: "lib/" is not allowed in a feature folder. Only api/, components/, consts/, features/, hooks/, types/, utils/ and index.ts are.',
    ])
    assert.deepEqual(lint('src/features/protected/components/Badge/Badge.tsx'), [
      'custom-rules/file-structure: "Badge/" is not allowed in components/. Only atoms/, molecules/, organisms/ and templates/ are.',
    ])
    assert.deepEqual(lint('src/common/components/atoms/badge/badge.tsx'), [
      'custom-rules/file-structure: Component folder "badge" must be PascalCase.',
    ])
    assert.deepEqual(lint('src/common/components/atoms/Badge/Badge.styles.ts'), [
      'custom-rules/file-structure: A component folder only holds Badge.tsx, Badge.hooks.ts, Badge.utils.ts, Badge.consts.ts, Badge.types.ts, api/. Every file is named after the folder "Badge".',
    ])
  })

  it('utils and hooks live in a folder named after them, consts and types sit flat', () => {
    const lint = lintFiles({
      'src/common/utils/formatTime.utils.ts': '',
      'src/common/utils/formatTime.ts': '',
      'src/common/utils/FormatTime/FormatTime.utils.ts': '',
      'src/common/hooks/timer/timer.hooks.ts': '',
      'src/common/types/user.types.ts': '',
      'src/common/consts/endpoints/endpoints.consts.ts': '',
      'src/common/utils/(Time)/format/format.utils.ts': '',
    })
    assert.deepEqual(lint('src/common/utils/formatTime.utils.ts'), [
      'custom-rules/file-structure: Files in utils/ live in a folder named after them: utils/formatTime/formatTime.utils.ts.',
    ])
    assert.deepEqual(lint('src/common/utils/formatTime.ts'), [
      'custom-rules/file-structure: Files in utils/ live in a folder named after them: utils/camelCase/camelCase.utils.ts.',
    ])
    const folderName = (name, role, example) => [
      `custom-rules/file-structure: Folder "${name}" in ${role}/ is a module folder and must be named ${example}, after its main file. If it only groups files, name it "(${name})".`,
    ]
    assert.deepEqual(lint('src/common/utils/FormatTime/FormatTime.utils.ts'), folderName('FormatTime', 'utils', 'camelCase'))
    assert.deepEqual(lint('src/common/hooks/timer/timer.hooks.ts'), folderName('timer', 'hooks', 'useCamelCase'))
    const flat = (role, example) => [
      `custom-rules/file-structure: Files in ${role}/ sit directly in it (or in a group folder) and are named ${role}/${example}.${role}.ts.`,
    ]
    assert.deepEqual(lint('src/common/types/user.types.ts'), flat('types', 'PascalCase'))
    assert.deepEqual(lint('src/common/consts/endpoints/endpoints.consts.ts'), flat('consts', 'camelCase'))
    assert.deepEqual(lint('src/common/utils/(Time)/format/format.utils.ts'), [
      'custom-rules/file-structure: Group folder "(Time)" must be kebab-case inside parentheses, e.g. "(side-panels)".',
    ])
  })

  it('module folders: named after their main file, private files stay inside', () => {
    const MODULE = 'src/common/utils/relativeTime'
    const lint = lintFiles({
      [`${MODULE}/relativeTime.utils.ts`]: "import { UNITS } from './relativeTime.consts'\n",
      [`${MODULE}/relativeTime.consts.ts`]: 'export const UNITS = []\n',
      [`${MODULE}/other.utils.ts`]: '',
      [`${MODULE}/deeper/a.utils.ts`]: '',
      'src/common/utils/props/Props.types.ts': '',
      'src/common/types/orphan/Orphan.consts.ts': '',
      [HOME_PAGE]: `import { UNITS } from '@/${MODULE.slice(4)}/relativeTime.consts'\n\n${view('HomePage')}`,
    })
    assert.deepEqual(lint(`${MODULE}/relativeTime.utils.ts`), [])
    assert.deepEqual(lint(`${MODULE}/other.utils.ts`), [
      'custom-rules/file-structure: Module folder "relativeTime" only holds relativeTime.utils.ts and its private relativeTime.consts.ts, relativeTime.hooks.ts, relativeTime.types.ts or relativeTime.utils.ts.',
    ])
    assert.deepEqual(lint(`${MODULE}/deeper/a.utils.ts`), [
      'custom-rules/file-structure: Module folder "relativeTime" in utils/ can only hold files, not folders.',
    ])
    assert.deepEqual(lint('src/common/utils/props/Props.types.ts'), [
      'custom-rules/file-structure: Module folder "props" only holds props.utils.ts and its private props.consts.ts, props.hooks.ts, props.types.ts or props.utils.ts.',
    ])
    assert.deepEqual(lint('src/common/types/orphan/Orphan.consts.ts'), [
      'custom-rules/file-structure: Files in types/ sit directly in it (or in a group folder) and are named types/PascalCase.types.ts.',
    ])
    assert.deepEqual(lint(HOME_PAGE), [
      'custom-rules/file-structure: relativeTime.consts.ts is private to src/common/utils/relativeTime: only files in that folder can import it.',
    ])
  })

  it("a common component's private files stay inside its folder", () => {
    const lint = lintFiles({
      'src/common/providers/QueryProvider/QueryProvider.consts.ts': 'export const CLIENT = {}\n',
      [HOME_PAGE]: `import { CLIENT } from '@/common/providers/QueryProvider/QueryProvider.consts'\n\n${view('HomePage')}`,
    })
    assert.deepEqual(lint(HOME_PAGE), [
      'custom-rules/file-structure: QueryProvider.consts.ts is private to src/common/providers/QueryProvider: only files in that folder can import it.',
    ])
  })
})

describe('file-content: each file only holds what its name says', () => {
  const lintFiles = files => createProject(files, { 'custom-rules/file-content': 'error' })
  const BADGE = 'src/common/components/atoms/Badge/Badge'

  it('a component file holds imports and one component', () => {
    const lint = lintFiles({
      [`${BADGE}.tsx`]: [
        "import type { BadgePropsT } from '@/common/components/atoms/Badge/Badge.types'",
        'type SizeT = "sm"',
        'const sizes = {}',
        'const format = () => null',
        'const useSize = () => null',
        'const Icon = () => <i />',
        'export const Badge = ({ size }: BadgePropsT) => <b />',
        'export const Inline = ({ size }: { size: string }) => <b />',
      ].join('\n'),
    })
    const move = (what, destination) =>
      `custom-rules/file-content: Badge.tsx only holds imports and \`export const Badge = (…) => …\`. Move ${what} to ${destination}.`
    assert.deepEqual(lint(`${BADGE}.tsx`), [
      move('type "SizeT"', 'Badge.types.ts'),
      move('const "sizes"', 'Badge.consts.ts'),
      move('function "format"', 'Badge.utils.ts'),
      move('hook "useSize"', 'Badge.hooks.ts'),
      move('component "Icon"', 'its own component folder'),
      move('component "Inline"', 'its own component folder'),
    ])
  })

  it('props types are never inline and the component is named after its folder', () => {
    const lint = lintFiles({
      [`${BADGE}.tsx`]: 'export const Badge = ({ size }: { size: string }) => <b />\n',
      'src/common/components/atoms/Chip/Chip.tsx': 'export const Tag = () => <b />\n',
    })
    assert.deepEqual(lint(`${BADGE}.tsx`), [
      'custom-rules/file-content: The props type of Badge is written inline → declare it as BadgePropsT in Badge.types.ts.',
    ])
    assert.deepEqual(lint('src/common/components/atoms/Chip/Chip.tsx'), [
      'custom-rules/file-content: Chip.tsx must export its component: `export const Chip = (…) => …`.',
      'custom-rules/file-content: Chip.tsx only holds imports and `export const Chip = (…) => …`. Move component "Tag" to its own component folder.',
    ])
  })

  it('a hook must call a hook', () => {
    const lint = lintFiles({
      'src/common/hooks/useTimer/useTimer.hooks.ts': "import { useState } from 'react'\n\nexport const useTimer = () => useState(0)\n",
      'src/common/hooks/useSum/useSum.hooks.ts': 'export const useSum = (a: number, b: number) => a + b\n',
      'src/common/hooks/useRoute/useRoute.hooks.ts': "import { Route } from 'x'\n\nexport const useRoute = () => Route.useParams()\n",
      'src/common/hooks/useLoad/useLoad.hooks.ts': "import { use } from 'react'\n\nexport const useLoad = (p: Promise<number>) => use(p)\n",
    })
    assert.deepEqual(lint('src/common/hooks/useTimer/useTimer.hooks.ts'), [])
    assert.deepEqual(lint('src/common/hooks/useRoute/useRoute.hooks.ts'), [])
    assert.deepEqual(lint('src/common/hooks/useLoad/useLoad.hooks.ts'), [])
    assert.deepEqual(lint('src/common/hooks/useSum/useSum.hooks.ts'), [
      'custom-rules/file-content: useSum calls no hook, so it is not a hook → rename it without "use" and move it to a .utils.ts file.',
    ])
  })

  it('utils, consts and types only hold their own kind', () => {
    const lint = lintFiles({
      'src/common/utils/formatTime/formatTime.utils.ts': [
        'type UnitT = string',
        'const UNITS = []',
        'const pad = () => null',
        'export const formatTime = () => pad()',
        'export const useFormat = () => null',
      ].join('\n'),
      'src/common/consts/units.consts.ts': 'const hidden = 1\nexport const units = []\nexport const UNITS = []\n',
      'src/common/types/Status.types.ts': 'export enum StatusE { Active }\n',
      'src/common/types/User.types.ts': 'type IdT = string\nexport type UserT = { id: IdT }\n',
    })
    assert.deepEqual(lint('src/common/utils/formatTime/formatTime.utils.ts'), [
      'custom-rules/file-content: type "UnitT" doesn\'t belong in a .utils.ts file, which only holds camelCase functions → move it to a .types.ts file.',
      'custom-rules/file-content: const "UNITS" doesn\'t belong in a .utils.ts file, which only holds camelCase functions → move it to a .consts.ts file.',
      'custom-rules/file-content: hook "useFormat" doesn\'t belong in a .utils.ts file, which only holds camelCase functions → move it to a .hooks.ts file.',
    ])
    assert.deepEqual(lint('src/common/consts/units.consts.ts'), [
      'custom-rules/file-content: const "hidden" must be exported: a .consts.ts file only holds exported UPPER_CASE constants.',
      'custom-rules/file-content: "units" must be UPPER_CASE in a .consts.ts file.',
      'custom-rules/file-content: units.consts.ts holds a single export, UNITS. Move units to their own files.',
    ])
    assert.deepEqual(lint('src/common/types/Status.types.ts'), [])
    assert.deepEqual(lint('src/common/types/User.types.ts'), [
      'custom-rules/file-content: type "IdT" must be exported: a .types.ts file only holds exported types (…T) and enums (…E).',
    ])
  })

  it('role folder files hold one export named after the file, component private files may hold several', () => {
    const lint = lintFiles({
      'src/common/utils/formatTime/formatTime.utils.ts': 'export const formatDate = () => null\n',
      'src/common/utils/parse/parse.utils.ts': 'export const parse = () => null\nexport const parseAll = () => null\n',
      [`${BADGE}.utils.ts`]: 'export const a = () => null\nexport const b = () => null\n',
      'src/common/utils/side/side.utils.ts': "console.log('x')\nexport { a } from 'x'\n",
    })
    assert.deepEqual(lint('src/common/utils/formatTime/formatTime.utils.ts'), [
      'custom-rules/file-content: formatTime.utils.ts must export formatTime, named after the file, not "formatDate".',
    ])
    assert.deepEqual(lint('src/common/utils/parse/parse.utils.ts'), [
      'custom-rules/file-content: parse.utils.ts holds a single export, parse. Move parseAll to their own files.',
    ])
    assert.deepEqual(lint(`${BADGE}.utils.ts`), [])
    assert.deepEqual(lint('src/common/utils/side/side.utils.ts'), [
      'custom-rules/file-content: Only imports and declarations are allowed at the top level of side.utils.ts.',
      "custom-rules/file-content: Export where you declare: `export { … }` and re-exports are only allowed in a feature's index.ts.",
    ])
  })
})

describe('api: one folder per operation, used only from hooks', () => {
  const API_RULES = { 'custom-rules/file-structure': 'error', 'custom-rules/file-content': 'error' }
  const HEADER = `${HOME}/HomeHeader`
  const OPERATION = `${HEADER}/api/useGetHomeHeader/useGetHomeHeader`
  const OPERATION_IMPORT = `@/${OPERATION.slice(4)}`
  const query = (name, url, hook = 'useQuery') =>
    `import { ${hook} } from '@tanstack/react-query'\n\nimport { ${url} } from '${OPERATION_IMPORT}.consts'\n\nexport const ${name} = () => ${hook}({ queryKey: [${url}], queryFn: () => null })\n`
  const VALID = {
    [`${HEADER}/HomeHeader.tsx`]:
      "import { useHomeHeader } from '@/features/protected/features/home/features/HomeHeader/HomeHeader.hooks'\n\nexport const HomeHeader = () => <b>{useHomeHeader()}</b>\n",
    [`${HEADER}/HomeHeader.hooks.ts`]: `import { useGetHomeHeader } from '${OPERATION_IMPORT}.api'\n\nexport const useHomeHeader = () => useGetHomeHeader()\n`,
    [`${OPERATION}.api.ts`]: query('useGetHomeHeader', 'GET_HOME_HEADER_URL'),
    [`${OPERATION}.consts.ts`]: "export const GET_HOME_HEADER_URL = 'api/home/header'\n",
    [`${OPERATION}.types.ts`]: 'export type GetHomeHeaderDtoT = { title: string }\nexport type UseGetHomeHeaderPropsT = { id: string }\n',
    [`${OPERATION}.handler.ts`]: [
      `import { GET_HOME_HEADER_URL } from '${OPERATION_IMPORT}.consts'`,
      'const TITLES = ["a"]',
      'const mockTitle = () => TITLES[0]',
      'export const handler = [createMswHandler({ url: GET_HOME_HEADER_URL, handler: mockTitle })]',
    ].join('\n'),
    'src/features/protected/features/home/api/useGetHomeProducts/useGetHomeProducts.api.ts':
      "import { useQuery } from '@tanstack/react-query'\n\nexport const useGetHomeProducts = () => useQuery({ queryKey: [HOME_PRODUCTS_URL] })\n",
    'src/common/api/useDeleteSession/useDeleteSession.api.ts':
      "import { useMutation } from '@tanstack/react-query'\n\nexport const useDeleteSession = () => useMutation({ mutationFn: () => null })\n",
  }

  it('operations sit in an operation folder in api/ at any level', () => {
    const lint = createProject(VALID, API_RULES)
    for (const path of Object.keys(VALID)) assert.deepEqual(lint(path), [], path)
  })

  it('operation names start with use + an HTTP method, operation folders hold only operation files', () => {
    const lint = createProject(
      {
        'src/common/api/getUser.api.ts': '',
        'src/common/api/useFetchUser/useFetchUser.api.ts': '',
        'src/common/api/usePatchUser/usePatchUser.hooks.ts': '',
        'src/common/api/usePatchUser/usePatchUser.types.ts': '',
      },
      { 'custom-rules/file-structure': 'error' }
    )
    assert.deepEqual(lint('src/common/api/getUser.api.ts'), [
      'custom-rules/file-structure: Operations live in a folder named after them: api/use<Method><Name>/use<Method><Name>.api.ts, where <Method> is one of Get|Post|Put|Patch|Delete|Head|Options.',
    ])
    assert.deepEqual(lint('src/common/api/useFetchUser/useFetchUser.api.ts'), [
      'custom-rules/file-structure: Operation folder "useFetchUser" must be named use<Method><Name>, where <Method> is one of Get|Post|Put|Patch|Delete|Head|Options, e.g. useGetUser.',
    ])
    assert.deepEqual(lint('src/common/api/usePatchUser/usePatchUser.hooks.ts'), [
      'custom-rules/file-structure: Operation folder "usePatchUser" only holds usePatchUser.api.ts and its usePatchUser.consts.ts, usePatchUser.types.ts, usePatchUser.handler.ts or usePatchUser.utils.ts.',
    ])
    assert.deepEqual(lint('src/common/api/usePatchUser/usePatchUser.types.ts'), [
      'custom-rules/file-structure: Module folder "usePatchUser" has no main file usePatchUser.api.ts.',
    ])
  })

  it('an operation is used only from .hooks.ts files, its consts and handler stay private', () => {
    const lint = createProject(
      {
        ...VALID,
        [`${HEADER}/HomeHeader.tsx`]: [
          `import { useGetHomeHeader } from '${OPERATION_IMPORT}.api'`,
          `import { GET_HOME_HEADER_URL } from '${OPERATION_IMPORT}.consts'`,
          `import type { GetHomeHeaderDtoT } from '${OPERATION_IMPORT}.types'`,
          `import { handler } from '${OPERATION_IMPORT}.handler'`,
          'export const HomeHeader = () => <b />',
        ].join('\n'),
      },
      { 'custom-rules/file-structure': 'error' }
    )
    assert.deepEqual(lint(`${HEADER}/HomeHeader.tsx`), [
      "custom-rules/file-structure: useGetHomeHeader.api.ts can only be used from a .hooks.ts file. Call it in this component's X.hooks.ts (or a hooks/ file) and use that hook instead.",
      'custom-rules/file-structure: useGetHomeHeader.consts.ts is private to src/features/protected/features/home/features/HomeHeader/api/useGetHomeHeader: only files in that folder can import it.',
      "custom-rules/file-structure: useGetHomeHeader.handler.ts is an MSW handler and is loaded automatically. Don't import it.",
    ])
  })

  it('reads call useQuery, writes call useMutation, and the queryKey starts with the URL', () => {
    const lint = createProject(
      {
        ...VALID,
        [`${OPERATION}.api.ts`]: query('useGetHomeHeader', 'GET_HOME_HEADER_URL', 'useMutation'),
        'src/common/api/useDeleteUser/useDeleteUser.api.ts': "export const useDeleteUser = () => useQuery({ queryKey: ['user'] })\n",
        'src/common/api/useGetUser/useGetUser.api.ts': "export const useGetUser = () => useQuery({ queryKey: ['user', USER_URL] })\n",
        'src/common/api/useHeadUser/useHeadUser.api.ts': 'export const useHeadUser = () => useInfiniteQuery({ queryKey: USER_KEYS })\n',
        'src/common/api/usePostUser/usePostUser.api.ts': 'type UsePostUserPropsT = {}\nexport const usePostUser = () => useMutation({})\n',
      },
      API_RULES
    )
    assert.deepEqual(lint(`${OPERATION}.api.ts`), [
      'custom-rules/file-content: useGetHomeHeader is a Get operation, so it must call useQuery or useInfiniteQuery or useSuspenseQuery or useSuspenseInfiniteQuery.',
    ])
    assert.deepEqual(lint('src/common/api/useDeleteUser/useDeleteUser.api.ts'), [
      'custom-rules/file-content: useDeleteUser is a Delete operation, so it must call useMutation.',
    ])
    const queryKey = name =>
      `custom-rules/file-content: The queryKey of ${name} must be an array that starts with the operation's URL constant (…_URL), e.g. [GET_USER_URL, id].`
    assert.deepEqual(lint('src/common/api/useGetUser/useGetUser.api.ts'), [queryKey('useGetUser')])
    assert.deepEqual(lint('src/common/api/useHeadUser/useHeadUser.api.ts'), [queryKey('useHeadUser')])
    assert.deepEqual(lint('src/common/api/usePostUser/usePostUser.api.ts'), [
      'custom-rules/file-content: type "UsePostUserPropsT" doesn\'t belong in a .api.ts file, which only holds one exported operation hook, use<Method><Name>, named after the file → move it to a .types.ts file.',
    ])
  })

  it('a handler only exports handler', () => {
    const lint = createProject(
      {
        ...VALID,
        [`${OPERATION}.handler.ts`]: 'export const MOCK = 1\nexport const handler = MOCK\n',
        'src/common/api/usePostUser/usePostUser.api.ts': 'export const usePostUser = () => useMutation({})\n',
        'src/common/api/usePostUser/usePostUser.handler.ts': 'const handler = 1\n',
      },
      API_RULES
    )
    assert.deepEqual(lint(`${OPERATION}.handler.ts`), [
      'custom-rules/file-content: useGetHomeHeader.handler.ts only exports `handler` (one MSW handler or an array of them). Keep everything else private.',
      'custom-rules/file-content: `handler` must be built with createMswHandler(…), or be an array of createMswHandler(…) calls.',
    ])
    assert.deepEqual(lint('src/common/api/usePostUser/usePostUser.handler.ts'), [
      'custom-rules/file-content: usePostUser.handler.ts must export its mock: `export const handler = createMswHandler(…)`.',
    ])
  })

  it('an operation in common/api used by one page moves down as a whole folder', () => {
    const lint = createProject({
      'src/common/api/useGetUser/useGetUser.api.ts': 'export const useGetUser = () => null\n',
      [`${HOME}/HomePage/HomePage.hooks.ts`]:
        "import { useGetUser } from '@/common/api/useGetUser/useGetUser.api'\n\nexport const useHomePage = () => useGetUser()\n",
    })
    assert.deepEqual(lint('src/common/api/useGetUser/useGetUser.api.ts'), [
      'custom-rules/feature-placement: useGetUser.api.ts lives in "common" but is only used under "protected/home/HomePage" (by HomePage.hooks.ts) → move it to src/features/protected/features/home/features/HomePage/api/useGetUser/',
    ])
  })

  it('operation types are named after the operation, hook props are never inline', () => {
    const lint = createProject(
      {
        ...VALID,
        [`${OPERATION}.types.ts`]: [
          'export type GetHomeHeaderDtoT = {}',
          'export type HeaderDtoT = {}',
          'export type GetHomeHeaderBodyT = {}',
          'export type HomeHeaderParamsT = {}',
          'export type GetHomeHeaderPropsT = {}',
          'export type HeaderItemT = {}',
        ].join('\n'),
        'src/common/api/usePostUser/usePostUser.api.ts': 'export const usePostUser = ({ id }: { id: string }) => useMutation({})\n',
      },
      API_RULES
    )
    const rename = (name, expected) =>
      `custom-rules/file-content: "${name}" must be named ${expected}: operation types are <Operation>DtoT (response), <Operation>BodyT (request body), <Operation>ParamsT (query params) and Use<Operation>PropsT (hook props).`
    assert.deepEqual(lint(`${OPERATION}.types.ts`), [
      rename('HeaderDtoT', 'GetHomeHeaderDtoT'),
      rename('HomeHeaderParamsT', 'GetHomeHeaderParamsT'),
      rename('GetHomeHeaderPropsT', 'UseGetHomeHeaderPropsT'),
    ])
    assert.deepEqual(lint('src/common/api/usePostUser/usePostUser.api.ts'), [
      'custom-rules/file-content: The props type of usePostUser is written inline → declare it as UsePostUserPropsT in usePostUser.types.ts.',
    ])
  })

  it('requests take their URL from a …_URL constant', () => {
    const lint = createProject(
      {
        ...VALID,
        'src/common/api/usePutUser/usePutUser.api.ts': [
          'export const usePutUser = () => {',
          '  const { requestClient } = createRequestClient()',
          '  return useMutation({',
          '    mutationFn: async (id: string) => {',
          '      await requestClient.put(PUT_USER_URL)',
          '      await requestClient.put(`${PUT_USER_URL}/${id}`)',
          "      await requestClient.post('api/users')",
          '      await requestClient.delete(`api/users/${id}`)',
          "      await params.get('id')",
          '    },',
          '  })',
          '}',
        ].join('\n'),
      },
      API_RULES
    )
    const message = method =>
      `custom-rules/file-content: requestClient.${method}(…) in usePutUser must take its URL from a …_URL constant, e.g. GET_USER_URL or \`\${GET_USER_URL}/\${id}\`, not a hardcoded string.`
    assert.deepEqual(lint('src/common/api/usePutUser/usePutUser.api.ts'), [message('post'), message('delete')])
  })
})
