import { dirname, join, relative, sep } from 'path'

import { getFileLevel, isGroupName, isInside } from './project.js'

export const ROLE_FOLDERS = ['consts', 'hooks', 'types', 'utils']
export const FLAT_ROLE_FOLDERS = ['consts', 'types']
const ATOMIC_FOLDERS = ['atoms', 'molecules', 'organisms', 'templates']
const FEATURE_ENTRIES = ['api', 'components', 'consts', 'features', 'hooks', 'types', 'utils']
const COMMON_ENTRIES = ['api', 'components', 'consts', 'hooks', 'providers', 'types', 'utils']
const OPERATION_FILES = ['api', 'consts', 'handler', 'types', 'utils']
const PUBLIC_OPERATION_FILES = ['api', 'types']
export const HTTP_METHODS = ['Get', 'Post', 'Put', 'Patch', 'Delete', 'Head', 'Options']
export const OPERATION_NAME = new RegExp(`^use(${HTTP_METHODS.join('|')})[A-Z][A-Za-z0-9]*$`)

const GROUP = /^\([a-z0-9]+(?:-[a-z0-9]+)*\)$/
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
const NAME_PATTERNS = {
  consts: { pattern: /^[a-z][A-Za-z0-9]*$/, example: 'camelCase' },
  hooks: { pattern: /^use[A-Z0-9][A-Za-z0-9]*$/, example: 'useCamelCase' },
  types: { pattern: PASCAL_CASE, example: 'PascalCase' },
  utils: { pattern: /^[a-z][A-Za-z0-9]*$/, example: 'camelCase' },
}

const splitName = fileName => {
  const match = /^(.+?)(?:\.([a-z]+))?\.(tsx?)$/.exec(fileName)
  return match ? { base: match[1], role: match[2] ?? null, extension: match[3] } : null
}

const roleFileExample = (role, name = NAME_PATTERNS[role].example) =>
  FLAT_ROLE_FOLDERS.includes(role) ? `${role}/${name}.${role}.ts` : `${role}/${name}/${name}.${role}.ts`

const checkFlatRoleFolder = (result, role, rest) => {
  const parts = rest.length === 1 ? splitName(rest[0]) : null
  const isNamed = parts && parts.role === role && parts.extension === 'ts' && NAME_PATTERNS[role].pattern.test(parts.base)
  if (!isNamed) {
    result.problems.push({ messageId: 'flatRoleFileName', data: { role, example: roleFileExample(role) } })
    return
  }
  result.role = role
  result.exportBase = parts.base
}

const createResult = () => ({
  problems: [],
  isComponentMain: false,
  isOperationFile: false,
  operation: null,
  componentName: null,
  role: null,
  exportBase: null,
  privateDir: null,
  inScope: true,
})

const checkGroups = (result, rest, dir) => {
  let index = 0
  let current = dir
  while (index < rest.length - 1 && isGroupName(rest[index])) {
    if (!GROUP.test(rest[index])) result.problems.push({ messageId: 'groupNotKebabCase', data: { name: rest[index] } })
    current = join(current, rest[index])
    index++
  }
  return { rest: rest.slice(index), dir: current }
}

const checkApiFolder = (result, rest, dir, snapshot) => {
  const grouped = checkGroups(result, rest, dir)
  const methods = HTTP_METHODS.join('|')

  if (grouped.rest.length === 1) {
    const parts = splitName(grouped.rest[0])
    const isOperation = parts && parts.role === 'api' && parts.extension === 'ts' && OPERATION_NAME.test(parts.base)
    const name = isOperation ? parts.base : 'use<Method><Name>'
    result.problems.push({ messageId: 'apiFileName', data: { methods, example: `api/${name}/${name}.api.ts` } })
    if (isOperation) {
      result.role = 'api'
      result.exportBase = parts.base
      result.operation = parts.base
    }
    return
  }

  const [operation, fileName] = grouped.rest
  if (grouped.rest.length > 2) {
    result.problems.push({ messageId: 'nestedModule', data: { name: operation, role: 'api' } })
    return
  }
  if (!OPERATION_NAME.test(operation)) {
    result.problems.push({ messageId: 'operationFolderName', data: { name: operation, methods } })
    return
  }
  const operationDir = join(grouped.dir, operation)
  const parts = splitName(fileName)
  if (!parts || parts.base !== operation || !OPERATION_FILES.includes(parts.role) || parts.extension !== 'ts') {
    result.problems.push({ messageId: 'invalidOperationFile', data: { name: operation } })
    return
  }
  result.role = parts.role
  result.isOperationFile = true
  result.operation = operation
  if (parts.role === 'api') {
    result.exportBase = operation
    return
  }
  if (!PUBLIC_OPERATION_FILES.includes(parts.role)) result.privateDir = operationDir
  if (!snapshot.files.has(join(operationDir, `${operation}.api.ts`))) {
    result.problems.push({ messageId: 'missingModuleMain', data: { name: operation, role: 'api' } })
  }
}

const checkComponentFolder = (result, rest, dir, { isUnit, snapshot }) => {
  const name = rest[0]
  const folder = join(dir, name)
  if (!isUnit && !PASCAL_CASE.test(name)) result.problems.push({ messageId: 'componentFolderNotPascalCase', data: { name } })
  if (rest[1] === 'api' && rest.length > 2) {
    checkApiFolder(result, rest.slice(2), join(folder, 'api'), snapshot)
    return
  }
  const allowed = { name, list: `${name}.tsx, ${name}.hooks.ts, ${name}.utils.ts, ${name}.consts.ts, ${name}.types.ts, api/` }
  if (rest.length !== 2) {
    result.problems.push({ messageId: 'invalidComponentFile', data: allowed })
    return
  }
  const parts = splitName(rest[1])
  if (!parts || parts.base !== name) {
    result.problems.push({ messageId: 'invalidComponentFile', data: allowed })
    return
  }
  if (parts.role === null) {
    result.isComponentMain = true
    result.componentName = name
    return
  }
  if (!ROLE_FOLDERS.includes(parts.role) || parts.extension !== 'ts') {
    result.problems.push({ messageId: 'invalidComponentFile', data: allowed })
    return
  }
  result.role = parts.role
  if (!isUnit) result.privateDir = folder
}

const checkComponentsFolder = (result, rest, dir, options) => {
  if (rest.length === 1 || !ATOMIC_FOLDERS.includes(rest[0])) {
    result.problems.push({ messageId: 'invalidAtomicFolder', data: { name: rest.length === 1 ? rest[0] : `${rest[0]}/` } })
    return
  }
  const grouped = checkGroups(result, rest.slice(1), join(dir, rest[0]))
  if (grouped.rest.length === 1) {
    result.problems.push({ messageId: 'looseComponentFile', data: {} })
    return
  }
  checkComponentFolder(result, grouped.rest, grouped.dir, options)
}

const checkRoleFolder = (result, role, rest, dir, snapshot) => {
  const grouped = checkGroups(result, rest, dir)
  if (FLAT_ROLE_FOLDERS.includes(role)) {
    checkFlatRoleFolder(result, role, grouped.rest)
    return
  }
  const { pattern, example } = NAME_PATTERNS[role]

  if (grouped.rest.length === 1) {
    const parts = splitName(grouped.rest[0])
    const isNamed = parts && parts.role === role && parts.extension === 'ts' && pattern.test(parts.base)
    result.problems.push({ messageId: 'roleFileName', data: { role, example: roleFileExample(role, isNamed ? parts.base : undefined) } })
    if (isNamed) {
      result.role = role
      result.exportBase = parts.base
    }
    return
  }

  const [moduleName, fileName] = grouped.rest
  if (grouped.rest.length > 2) {
    result.problems.push({ messageId: 'nestedModule', data: { name: moduleName, role } })
    return
  }
  if (!pattern.test(moduleName)) {
    result.problems.push({ messageId: 'moduleFolderName', data: { name: moduleName, role, example } })
    return
  }
  const moduleDir = join(grouped.dir, moduleName)
  const parts = splitName(fileName)
  if (!parts || parts.base !== moduleName || !ROLE_FOLDERS.includes(parts.role) || parts.extension !== 'ts') {
    result.problems.push({ messageId: 'invalidModuleFile', data: { name: moduleName, role } })
    return
  }
  result.role = parts.role
  if (parts.role === role) {
    result.exportBase = moduleName
    return
  }
  result.privateDir = moduleDir
  if (!snapshot.files.has(join(moduleDir, `${moduleName}.${role}.ts`))) {
    result.problems.push({ messageId: 'missingModuleMain', data: { name: moduleName, role } })
  }
}

const describeCommonFile = (snapshot, file, result) => {
  const rest = relative(snapshot.commonDir, file).split(sep)
  if (rest.length === 1) {
    result.problems.push({ messageId: 'looseCommonFile', data: {} })
    return
  }
  const [entry, ...inner] = rest
  const dir = join(snapshot.commonDir, entry)
  if (!COMMON_ENTRIES.includes(entry)) {
    result.problems.push({ messageId: 'invalidCommonEntry', data: { name: entry } })
  } else if (entry === 'components') {
    checkComponentsFolder(result, inner, dir, { isUnit: false, snapshot })
  } else if (entry === 'api') {
    checkApiFolder(result, inner, dir, snapshot)
  } else if (entry === 'providers') {
    const grouped = checkGroups(result, inner, dir)
    if (grouped.rest.length === 1) result.problems.push({ messageId: 'looseComponentFile', data: {} })
    else checkComponentFolder(result, grouped.rest, grouped.dir, { isUnit: false, snapshot })
  } else {
    checkRoleFolder(result, entry, inner, dir, snapshot)
  }
}

const describeFeatureFile = (snapshot, file, result) => {
  const { level, isLoose } = getFileLevel(snapshot, file)
  if (isLoose) return
  if (level.kind === 'unit') {
    checkComponentFolder(result, [level.name, ...relative(level.dir, file).split(sep)], dirname(level.dir), { isUnit: true, snapshot })
    return
  }
  const rest = relative(level.dir, file).split(sep)
  const [entry, ...inner] = rest
  const dir = join(level.dir, entry)
  if (rest.length === 1) {
    if (!/^index\.ts$/.test(entry)) result.problems.push({ messageId: 'invalidFeatureEntry', data: { name: entry } })
  } else if (!FEATURE_ENTRIES.includes(entry)) {
    result.problems.push({ messageId: 'invalidFeatureEntry', data: { name: `${entry}/` } })
  } else if (entry === 'components') {
    checkComponentsFolder(result, inner, dir, { isUnit: false, snapshot })
  } else if (entry === 'api') {
    checkApiFolder(result, inner, dir, snapshot)
  } else if (ROLE_FOLDERS.includes(entry)) {
    checkRoleFolder(result, entry, inner, dir, snapshot)
  }
}

export const describeFile = (snapshot, file) => {
  snapshot.fileStructures ??= new Map()
  const cached = snapshot.fileStructures.get(file)
  if (cached) return cached

  const result = createResult()
  if (isInside(join(snapshot.commonDir, 'components', 'ui'), file)) result.inScope = false
  else if (isInside(snapshot.commonDir, file)) describeCommonFile(snapshot, file, result)
  else if (isInside(snapshot.featuresDir, file)) describeFeatureFile(snapshot, file, result)
  else result.inScope = false

  snapshot.fileStructures.set(file, result)
  return result
}
