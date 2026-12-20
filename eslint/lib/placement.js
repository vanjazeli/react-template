import { basename, dirname, extname, join, relative, resolve, sep } from 'path'

import { ALL_EXPORTS, extractModuleInfo } from './extractModuleInfo.js'
import { FLAT_ROLE_FOLDERS } from './fileStructure.js'
import { closestCommonAncestor, getFeatureSettings, getFileLevel, getSnapshot, isStrictDescendant, resolveImport } from './project.js'

const ROLES = ['consts', 'hooks', 'types', 'utils']
const ATOMIC_FOLDERS = ['atoms', 'molecules', 'organisms', 'templates']
const MAX_PASSES = 25
const MAX_LISTED_USERS = 4

const isComponentFile = file => /\.[jt]sx$/.test(file) && !basename(file, extname(file)).includes('.')

const isExemptFile = (file, fileLevel) =>
  file.endsWith('.handler.ts') || fileLevel.isUnitEntry || fileLevel.isFeatureIndex || (fileLevel.inFeatures && fileLevel.isLoose)

const isPlacementCandidate = (snapshot, file) => {
  const fileLevel = getFileLevel(snapshot, file)
  if (isExemptFile(file, fileLevel)) return false
  if (fileLevel.inFeatures) return true
  return fileLevel.inCommon && snapshot.checkedCommonFolders.includes(fileLevel.commonFolder)
}

export const clampForComponent = (file, level) => (isComponentFile(file) && level.kind === 'unit' ? level.parent : level)

const analyze = (snapshot, files) => {
  const edges = new Map()
  const users = new Map()
  const usersOf = (target, name) => {
    let byName = users.get(target)
    if (!byName) users.set(target, (byName = new Map()))
    let set = byName.get(name)
    if (!set) byName.set(name, (set = new Set()))
    return set
  }

  for (const [file, { info }] of files) {
    const fileEdges = []
    for (const entry of info.imports) {
      const target = resolveImport(snapshot, files, entry.specifier, file)
      fileEdges.push({ ...entry, target })
      if (!target || target === file) continue
      const names = entry.names === ALL_EXPORTS ? files.get(target).info.exports.map(({ name }) => name) : entry.names
      for (const name of names) usersOf(target, name).add(file)
    }
    edges.set(file, fileEdges)
  }

  const effectiveLevels = new Map()
  const levelOf = file => effectiveLevels.get(file) ?? getFileLevel(snapshot, file).level
  const candidates = [...files.keys()].filter(file => isPlacementCandidate(snapshot, file))
  const placements = new Map()

  const computePlacement = file => {
    const fileLevel = getFileLevel(snapshot, file)
    const byName = users.get(file)
    const exportTargets = []
    for (const exported of files.get(file).info.exports) {
      const exportUsers = byName?.get(exported.name)
      if (!exportUsers?.size) continue
      const target = clampForComponent(file, closestCommonAncestor([...exportUsers].map(levelOf)))
      exportTargets.push({ ...exported, users: exportUsers, target })
    }
    const [first] = exportTargets
    const movesAsWhole =
      first && exportTargets.every(({ target }) => target === first.target) && isStrictDescendant(first.target, fileLevel.placement)
    return { placement: fileLevel.placement, exports: exportTargets, fileTarget: movesAsWhole ? first.target : null }
  }

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false
    for (const file of candidates) {
      const result = computePlacement(file)
      placements.set(file, result)
      if ((effectiveLevels.get(file) ?? null) !== result.fileTarget) {
        if (result.fileTarget) effectiveLevels.set(file, result.fileTarget)
        else effectiveLevels.delete(file)
        changed = true
      }
    }
    if (!changed) break
  }

  return { files, edges, users, placements }
}

export const getAnalysis = context => {
  const settings = getFeatureSettings(context)
  const snapshot = getSnapshot(settings)
  const file = resolve(context.filename)
  const text = context.sourceCode.text

  if (snapshot.files.get(file)?.text === text) {
    snapshot.analyses.base ??= analyze(snapshot, snapshot.files)
    return { snapshot, file, analysis: snapshot.analyses.base }
  }

  const override = snapshot.analyses.override
  if (override?.file === file && override.text === text) return { snapshot, file, analysis: override.analysis }

  const files = new Map(snapshot.files)
  files.set(file, { text, info: extractModuleInfo(file, text) })
  const analysis = analyze(snapshot, files)
  snapshot.analyses.override = { file, text, analysis }
  return { snapshot, file, analysis }
}

export const getUsers = (analysis, target, names) => {
  const byName = analysis.users.get(target)
  if (!byName) return new Set()
  const selected = names === ALL_EXPORTS ? [...byName.keys()] : names
  return new Set(selected.flatMap(name => [...(byName.get(name) ?? [])]))
}

const roleOf = (file, pathInLevel) => {
  const stem = basename(file, extname(file))
  const suffix = stem.includes('.') ? stem.slice(stem.lastIndexOf('.') + 1) : null
  if (ROLES.includes(suffix)) return suffix
  return pathInLevel.split(sep).find(segment => ROLES.includes(segment)) ?? null
}

const fileNameFromExport = (name, role) => {
  if (role === 'types') return name.replace(/(?<=[a-z0-9])[TE]$/, '')
  if (role === 'consts' && /^[A-Z0-9_]+$/.test(name)) return name.toLowerCase().replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase())
  return name
}

const moduleFile = (dir, name, role, extension) =>
  FLAT_ROLE_FOLDERS.includes(role) ? join(dir, `${name}.${role}${extension}`) : join(dir, name, `${name}.${role}${extension}`)

export const suggestDestination = (snapshot, file, target, { names = [], isSplit = false } = {}) => {
  const fileLevel = getFileLevel(snapshot, file)
  const fromDir = fileLevel.level.dir
  const pathInLevel = relative(fromDir, file)
  const extension = extname(file)
  const stem = basename(file, extension)
  const isInApiFolder = pathInLevel.split(sep).slice(0, -1).includes('api')
  const role = roleOf(file, pathInLevel)
  const targetDir = target.dir
  const fileName = basename(file)
  const withAtomicFolder = componentsPath => {
    const [first, second, ...rest] = componentsPath.split(sep)
    if (target.kind === 'unit' || first !== 'components' || ATOMIC_FOLDERS.includes(second)) return componentsPath
    return join(first, `<${ATOMIC_FOLDERS.join('|')}>`, second, ...rest)
  }

  if (fileLevel.isUnitEntry) {
    return { path: join(targetDir, withAtomicFolder(join('components', fileLevel.level.name))), isFolder: true }
  }

  if (isInApiFolder) {
    const segments = pathInLevel.split(sep)
    const inApi = segments.slice(segments.lastIndexOf('api') + 1)
    if (inApi.length > 1) return { path: join(targetDir, 'api', ...inApi.slice(0, -1)), isFolder: true }
    return { path: join(targetDir, 'api', stem.split('.')[0]), isFolder: true }
  }

  if (target.kind === 'unit') {
    if (role) return { path: join(targetDir, `${target.name}.${role}${extension}`), isFolder: false }
    return { path: join(targetDir, fileName), isFolder: false }
  }

  if (fileLevel.level.kind === 'unit') {
    if (role) {
      const name = names.length === 1 ? fileNameFromExport(names[0], role) : stem.split('.')[0]
      return { path: moduleFile(join(targetDir, role), name, role, extension), isFolder: false }
    }
    if (isComponentFile(file)) return { path: join(targetDir, withAtomicFolder(join('components', stem))), isFolder: true }
    return { path: join(targetDir, fileName), isFolder: false }
  }

  if (pathInLevel.startsWith('..')) return { path: join(targetDir, fileName), isFolder: false }

  const isModuleMain = role && !FLAT_ROLE_FOLDERS.includes(role) && stem === `${basename(dirname(file))}.${role}`
  const roleDir = isModuleMain ? dirname(dirname(pathInLevel)) : dirname(pathInLevel)

  if (isSplit && role && names.length === 1) {
    return { path: moduleFile(join(targetDir, roleDir), fileNameFromExport(names[0], role), role, extension), isFolder: false }
  }

  if (isModuleMain) return { path: join(targetDir, dirname(pathInLevel)), isFolder: true }
  if (role && !FLAT_ROLE_FOLDERS.includes(role) && !isComponentFile(file) && basename(dirname(file)) === role) {
    return { path: moduleFile(join(targetDir, roleDir), stem.split('.')[0], role, extension), isFolder: false }
  }

  if (isComponentFile(file) && basename(dirname(file)) === stem) {
    return { path: join(targetDir, withAtomicFolder(dirname(pathInLevel))), isFolder: true }
  }
  return { path: join(targetDir, withAtomicFolder(pathInLevel)), isFolder: false }
}

const toDisplayPath = (snapshot, path) => relative(dirname(snapshot.srcDir), path).split(sep).join('/')

export const describeDestination = (snapshot, analysis, destination) => {
  const shown = toDisplayPath(snapshot, destination.path) + (destination.isFolder ? '/' : '')
  const exists = destination.isFolder ? snapshot.dirs.has(destination.path) : analysis.files.has(destination.path)
  if (!exists) return shown
  return `${shown} (merge into the existing ${destination.isFolder ? 'folder' : 'file'})`
}

export const describeUsers = users => {
  const names = [...new Set([...users].map(user => basename(user)))].sort()
  const listed = names.slice(0, MAX_LISTED_USERS).join(', ')
  return names.length > MAX_LISTED_USERS ? `${listed} and ${names.length - MAX_LISTED_USERS} more` : listed
}

export const getLocation = (context, start, end) => ({
  start: context.sourceCode.getLocFromIndex(start),
  end: context.sourceCode.getLocFromIndex(end),
})
