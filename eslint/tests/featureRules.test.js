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
const FORMAT_TIME = 'src/features/protected/utils/formatTime.utils.ts'

const BASE_TREE = {
  [PROFILE_PAGE]: 'export const ProfilePage = () => null\n',
  [LOGIN_PAGE]: 'export const LoginPage = () => null\n',
}

const component = (name, imports = []) =>
  `${imports.map(([names, from]) => `import { ${names} } from '${from}'\n`).join('')}\nexport const ${name} = () => null\n`

const createProject = files => {
  const root = mkdtempSync(join(tmpdir(), 'feature-rules-'))
  const tree = { ...BASE_TREE, ...files }
  for (const [path, content] of Object.entries(tree)) {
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
      rules: {
        'custom-rules/feature-boundaries': 'error',
        'custom-rules/feature-placement': 'error',
        'custom-rules/feature-structure': 'error',
        'custom-rules/features-barrel-file-enforcement': 'error',
      },
    },
  ]
  return (path, code = tree[path]) =>
    linter.verify(code, config, { filename: join(root, path) }).map(({ ruleId, message }) => `${ruleId}: ${message}`)
}

describe('feature-placement: code defined higher than where it is used', () => {
  it('example 1: a util used by one page moves into that page', () => {
    const lint = createProject({
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [HOME_PAGE]: component('HomePage', [['formatTime', '@/features/protected/utils/formatTime.utils']]),
    })
    assert.deepEqual(lint(FORMAT_TIME), [
      'custom-rules/feature-placement: formatTime.utils.ts lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
    assert.deepEqual(lint(HOME_PAGE), [])
  })

  it('example 2: a util used by two nested pages moves to their closest common feature', () => {
    const lint = createProject({
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [`${HOME}/home-main/features/HomeMainPage/HomeMainPage.tsx`]: component('HomeMainPage', [
        ['formatTime', '@/features/protected/utils/formatTime.utils'],
      ]),
      [`${HOME}/home-side/features/HomeSidePage/HomeSidePage.tsx`]: component('HomeSidePage', [
        ['formatTime', '@/features/protected/utils/formatTime.utils'],
      ]),
    })
    assert.deepEqual(lint(FORMAT_TIME), [
      'custom-rules/feature-placement: formatTime.utils.ts lives in "protected" but is only used under "protected/home" (by HomeMainPage.tsx, HomeSidePage.tsx) → move it to src/features/protected/features/home/utils/formatTime.utils.ts',
    ])
  })

  it('exports used in different places are split', () => {
    const lint = createProject({
      [FORMAT_TIME]:
        'export const formatTime = (date: Date) => date.toISOString()\nexport const formatDate = (date: Date) => date.toDateString()\n',
      [HOME_PAGE]: component('HomePage', [['formatTime', '@/features/protected/utils/formatTime.utils']]),
      [PROFILE_PAGE]: component('ProfilePage', [['formatDate', '@/features/protected/utils/formatTime.utils']]),
    })
    assert.deepEqual(lint(FORMAT_TIME), [
      'custom-rules/feature-placement: "formatTime" lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → split it out of formatTime.utils.ts into src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
      'custom-rules/feature-placement: "formatDate" lives in "protected" but is only used under "protected/profile/ProfilePage" (by ProfilePage.tsx) → split it out of formatTime.utils.ts into src/features/protected/features/profile/features/ProfilePage/ProfilePage.utils.ts',
    ])
  })

  it('a chain of helpers is reported in one run', () => {
    const lint = createProject({
      'src/features/protected/utils/a.utils.ts': 'export const a = 1\n',
      'src/features/protected/utils/b.utils.ts': "import { a } from '@/features/protected/utils/a.utils'\n\nexport const b = a + 1\n",
      [HOME_PAGE]: component('HomePage', [['b', '@/features/protected/utils/b.utils']]),
    })
    assert.deepEqual(lint('src/features/protected/utils/b.utils.ts'), [
      'custom-rules/feature-placement: b.utils.ts lives in "protected" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
    assert.deepEqual(lint('src/features/protected/utils/a.utils.ts'), [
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
      'src/features/protected/components/Badge/Badge.tsx': 'export const Badge = () => null\n',
      [HOME_PAGE]: component('HomePage', [['Badge', '@/features/protected/components/Badge/Badge']]),
    })
    assert.deepEqual(lint('src/features/protected/components/Badge/Badge.tsx'), [
      'custom-rules/feature-placement: Badge.tsx lives in "protected" but is only used under "protected/home" (by HomePage.tsx) → move it to src/features/protected/features/home/components/Badge/',
    ])
  })

  it('code that is already in the right place, entries, indexes and unused code are not reported', () => {
    const lint = createProject({
      [`${HOME}/HomePage/HomePage.utils.ts`]: 'export const homeOnly = () => 1\n',
      [HOME_PAGE]: component('HomePage', [
        ['homeOnly', '@/features/protected/features/home/features/HomePage/HomePage.utils'],
        ['formatTime', '@/features/protected/utils/formatTime.utils'],
      ]),
      [FORMAT_TIME]: 'export const formatTime = (date: Date) => date.toISOString()\n',
      [PROFILE_PAGE]: component('ProfilePage', [['formatTime', '@/features/protected/utils/formatTime.utils']]),
      'src/features/protected/utils/unused.utils.ts': 'export const unused = 1\n',
      'src/features/protected/features/home/index.ts':
        "export { HomePage } from '@/features/protected/features/home/features/HomePage/HomePage'\n",
    })
    for (const path of [
      `${HOME}/HomePage/HomePage.utils.ts`,
      HOME_PAGE,
      FORMAT_TIME,
      'src/features/protected/utils/unused.utils.ts',
      'src/features/protected/features/home/index.ts',
    ]) {
      assert.deepEqual(lint(path), [], path)
    }
  })
})

describe('feature-placement in common', () => {
  const lint = createProject({
    'src/common/utils/formatPrice.utils.ts': 'export const formatPrice = (value: number) => `${value} EUR`\n',
    'src/common/utils/formatDate.utils.ts': 'export const formatDate = (date: Date) => date.toDateString()\n',
    'src/common/utils/unused.utils.ts': 'export const unused = 1\n',
    'src/common/utils/requestClient.utils.ts':
      '/* eslint-disable custom-rules/feature-placement -- global by design */\nexport const requestClient = () => null\n',
    'src/common/utils/cn.utils.ts': 'export const cn = (...names: Array<string>) => names.join(" ")\n',
    'src/common/components/atoms/Badge/Badge.tsx': "import { cn } from '@/common/utils/cn.utils'\n\nexport const Badge = () => cn('a')\n",
    [HOME_PAGE]: component('HomePage', [
      ['formatPrice', '@/common/utils/formatPrice.utils'],
      ['formatDate', '@/common/utils/formatDate.utils'],
      ['requestClient', '@/common/utils/requestClient.utils'],
      ['Badge', '@/common/components/atoms/Badge/Badge'],
    ]),
    [LOGIN_PAGE]: component('LoginPage', [['formatDate', '@/common/utils/formatDate.utils']]),
  })

  it('a util used by only one top-level feature is reported', () => {
    assert.deepEqual(lint('src/common/utils/formatPrice.utils.ts'), [
      'custom-rules/feature-placement: formatPrice.utils.ts lives in "common" but is only used under "protected/home/HomePage" (by HomePage.tsx) → move it to src/features/protected/features/home/features/HomePage/HomePage.utils.ts',
    ])
  })

  it('shared across top-level features, used inside common, unused, global by design, or a component: not reported', () => {
    for (const path of [
      'src/common/utils/formatDate.utils.ts',
      'src/common/utils/cn.utils.ts',
      'src/common/utils/unused.utils.ts',
      'src/common/utils/requestClient.utils.ts',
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
      [HOME_PAGE]: component('HomePage', [['formatTime', '@/features/protected/utils/formatTime.utils']]),
      [LOGIN_PAGE]: component('LoginPage', [['formatTime', '@/features/protected/utils/formatTime.utils']]),
    })
    assert.deepEqual(lint(LOGIN_PAGE), [
      'custom-rules/feature-boundaries: "guest/login/LoginPage" can\'t import formatTime.utils.ts from "protected", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, LoginPage.tsx) is "common" → move it to src/common/utils/formatTime.utils.ts',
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
      'custom-rules/feature-boundaries: "protected/home/HomeHeader" can\'t import HomePage.utils.ts from "protected/home/HomePage", which is not one of its ancestors. Closest common ancestor of its users (HomeHeader.tsx, HomePage.tsx) is "protected/home" → move it to src/features/protected/features/home/utils/homeOnly.utils.ts',
    ])
  })

  it('a component used by a sibling feature moves to their common feature as a folder', () => {
    const lint = createProject({
      [`${HOME}/HomeHeader/HomeHeader.tsx`]: 'export const HomeHeader = () => null\n',
      [HOME_PAGE]: component('HomePage', [['HomeHeader', '@/features/protected/features/home/features/HomeHeader/HomeHeader']]),
      [PROFILE_PAGE]: component('ProfilePage', [['HomeHeader', '@/features/protected/features/home/features/HomeHeader/HomeHeader']]),
    })
    assert.deepEqual(lint(PROFILE_PAGE), [
      'custom-rules/feature-boundaries: "protected/profile/ProfilePage" can\'t import HomeHeader.tsx from "protected/home", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, ProfilePage.tsx) is "protected" → move it to src/features/protected/components/HomeHeader/',
    ])
  })

  it('re-exports and import() are checked too, including unsaved editor text', () => {
    const lint = createProject({
      [`${HOME}/HomePage/HomePage.utils.ts`]: 'export const homeOnly = () => 1\n',
      [HOME_PAGE]: component('HomePage', [['homeOnly', '@/features/protected/features/home/features/HomePage/HomePage.utils']]),
      'src/features/protected/features/profile/index.ts':
        "export { homeOnly } from '@/features/protected/features/home/features/HomePage/HomePage.utils'\n",
    })
    const expected = consumer =>
      `custom-rules/feature-boundaries: "${consumer}" can't import HomePage.utils.ts from "protected/home/HomePage", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, ${consumer === 'protected/profile' ? 'index.ts' : 'ProfilePage.tsx'}) is "protected" → move it to src/features/protected/utils/homeOnly.utils.ts`
    assert.deepEqual(lint('src/features/protected/features/profile/index.ts'), [expected('protected/profile')])
    const unsaved = "export const ProfilePage = () => import('@/features/protected/features/home/features/HomePage/HomePage.utils')\n"
    assert.deepEqual(lint(PROFILE_PAGE, unsaved), [
      `custom-rules/feature-boundaries: "protected/profile/ProfilePage" can't import HomePage.utils.ts from "protected/home/HomePage", which is not one of its ancestors. Closest common ancestor of its users (HomePage.tsx, ProfilePage.tsx, index.ts) is "protected" → move it to src/features/protected/utils/homeOnly.utils.ts`,
    ])
  })

  it("a feature's index.ts is only for routes, setup and its parent's index.ts", () => {
    const homeIndex = "export { HomePage } from '@/features/protected/features/home/features/HomePage/HomePage'\n"
    const lint = createProject({
      [HOME_PAGE]: 'export const HomePage = () => null\n',
      'src/features/protected/features/home/index.ts': homeIndex,
      'src/features/protected/index.ts': "export { HomePage } from '@/features/protected/features/home'\n",
      'src/features/protected/components/Layout/Layout.tsx': component('Layout', [['HomePage', '@/features/protected/features/home']]),
      [LOGIN_PAGE]: component('LoginPage', [['HomePage', '@/features/protected']]),
      'src/routes/home.tsx': component('Route', [['HomePage', '@/features/protected']]),
    })
    assert.deepEqual(lint('src/features/protected/index.ts'), [])
    assert.deepEqual(lint('src/routes/home.tsx'), [])
    assert.deepEqual(lint('src/features/protected/components/Layout/Layout.tsx'), [
      'custom-rules/feature-boundaries: "protected" can\'t import feature "protected/home" through its index.ts. Only routes, setup and the index.ts of its parent feature "protected" may import it.',
    ])
    assert.deepEqual(lint(LOGIN_PAGE), [
      'custom-rules/feature-boundaries: "guest/login/LoginPage" can\'t import feature "protected" through its index.ts. Only routes and setup may import a top-level feature.',
    ])
  })
})

describe('features-barrel-file-enforcement', () => {
  it('routes cannot bypass index.ts with re-exports or import()', () => {
    const lint = createProject({
      [HOME_PAGE]: 'export const HomePage = () => null\n',
      'src/routes/lazy.tsx':
        "export { HomePage } from '@/features/protected/features/home/features/HomePage/HomePage'\nexport const load = () => import('@/features/protected/features/home/features/HomePage/HomePage')\n",
    })
    const message =
      'custom-rules/features-barrel-file-enforcement: Import "@/features/protected/features/home/features/HomePage/HomePage" must go through an index.ts barrel file.'
    assert.deepEqual(lint('src/routes/lazy.tsx'), [message, message])
  })
})

describe('feature-structure', () => {
  const cases = [
    [
      'a features/ folder mixing features and components',
      {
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
      { 'src/features/protected/features/Settings/features/SettingsPage/SettingsPage.tsx': 'export const SettingsPage = () => null\n' },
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
