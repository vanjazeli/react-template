import { readdirSync, readFileSync, statSync } from 'fs'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'path'

import { extractModuleInfo } from './extractModuleInfo.js'

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx']
const RESOLVE_SUFFIXES = ['', ...SOURCE_EXTENSIONS, ...SOURCE_EXTENSIONS.map(extension => `${sep}index${extension}`)]
const DEFAULT_CHECKED_COMMON_FOLDERS = ['api', 'consts', 'hooks', 'types', 'utils']

const SNAPSHOT_TTL_MS = 1000

const parseCache = new Map()
const snapshots = new Map()

export const getFeatureSettings = context => {
  const settings = context.settings?.features ?? {}
  return {
    srcDir: resolve(settings.srcDir ?? join(context.cwd, 'src')),
    checkedCommonFolders: settings.checkedCommonFolders ?? DEFAULT_CHECKED_COMMON_FOLDERS,
  }
}

export const isInside = (dir, path) => {
  const rel = relative(dir, path)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

const readModule = file => {
  const { mtimeMs, size } = statSync(file)
  const cached = parseCache.get(file)
  if (cached && cached.mtimeMs === mtimeMs && cached.size === size) return cached.module

  const text = readFileSync(file, 'utf8')
  const module = { text, info: extractModuleInfo(file, text) }
  parseCache.set(file, { mtimeMs, size, module })
  return module
}

const scanSourceTree = (dir, snapshot) => {
  let entries = []
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  const children = []
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      children.push({ name: entry.name, isDirectory: true })
      snapshot.dirs.add(path)
      scanSourceTree(path, snapshot)
    } else {
      children.push({ name: entry.name, isDirectory: false })
      if (SOURCE_EXTENSIONS.includes(extname(entry.name)) && !entry.name.endsWith('.d.ts')) {
        snapshot.files.set(path, readModule(path))
      }
    }
  }
  snapshot.children.set(dir, children)
}

const createSnapshot = settings => {
  const { srcDir } = settings
  const commonDir = join(srcDir, 'common')
  const snapshot = {
    ...settings,
    createdAt: Date.now(),
    commonDir,
    featuresDir: join(srcDir, 'features'),
    files: new Map(),
    dirs: new Set([srcDir]),
    children: new Map(),
    levels: new Map(),
    fileLevels: new Map(),
    analyses: new Map(),
  }
  snapshot.root = { kind: 'root', key: '', label: 'common', name: 'common', dir: commonDir, parent: null, depth: 0 }
  scanSourceTree(srcDir, snapshot)
  return snapshot
}

export const getSnapshot = settings => {
  const key = `${settings.srcDir}|${settings.checkedCommonFolders.join(',')}`
  const existing = snapshots.get(key)
  if (existing && Date.now() - existing.createdAt < SNAPSHOT_TTL_MS) return existing
  const snapshot = createSnapshot(settings)
  snapshots.set(key, snapshot)
  return snapshot
}

export const isGroupName = name => /^\(.*\)$/.test(name)

export const toPascalCase = name =>
  name
    .split('-')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')

const internLevel = (snapshot, kind, name, dir, parent) => {
  let level = snapshot.levels.get(dir)
  if (!level) {
    const key = parent.key ? `${parent.key}/${name}` : name
    level = { kind, key, label: key, name, dir, parent, depth: parent.depth + 1 }
    snapshot.levels.set(dir, level)
  }
  return level
}

export const getFeaturesFolderChildren = (snapshot, featuresFolder) =>
  (snapshot.children.get(featuresFolder) ?? [])
    .filter(child => child.isDirectory)
    .flatMap(child => {
      const dir = join(featuresFolder, child.name)
      if (isGroupName(child.name)) return getFeaturesFolderChildren(snapshot, dir)
      return [{ name: child.name, dir, isFeature: snapshot.dirs.has(join(dir, 'features')) }]
    })

export const getFeatureInfo = (snapshot, feature) => {
  const featuresFolder = join(feature.dir, 'features')
  const children = getFeaturesFolderChildren(snapshot, featuresFolder)
  const name = toPascalCase(feature.name)
  const pageName = `${name}Page`
  const page = children.find(child => !child.isFeature && child.name === pageName)
  const pageDir = page?.dir ?? join(featuresFolder, pageName)
  return {
    isLeaf: !children.some(child => child.isFeature),
    pageName,
    pageSpecifier: `@/${relative(snapshot.srcDir, join(pageDir, pageName)).split(sep).join('/')}`,
    indexFile: SOURCE_EXTENSIONS.map(extension => join(feature.dir, `index${extension}`)).find(file => snapshot.files.has(file)) ?? null,
  }
}

export const isPageUnit = level => level.kind === 'unit' && level.name === `${toPascalCase(level.parent.name)}Page`

export const getFileLevel = (snapshot, file) => {
  const cached = snapshot.fileLevels.get(file)
  if (cached) return cached

  let result
  if (!isInside(snapshot.featuresDir, file)) {
    const rel = relative(snapshot.commonDir, file)
    const inCommon = isInside(snapshot.commonDir, file)
    result = {
      level: snapshot.root,
      placement: snapshot.root,
      inFeatures: false,
      inCommon,
      commonFolder: inCommon && rel.includes(sep) ? rel.split(sep)[0] : null,
      isUnitEntry: false,
      isFeatureIndex: false,
    }
  } else {
    const segments = relative(snapshot.featuresDir, file).split(sep)
    let level = snapshot.root
    let featuresFolder = snapshot.featuresDir
    let index = 0
    let isLoose = true
    while (index < segments.length - 1) {
      if (isGroupName(segments[index])) {
        featuresFolder = join(featuresFolder, segments[index])
        index++
        continue
      }
      const dir = join(featuresFolder, segments[index])
      const isFeature = level === snapshot.root || snapshot.dirs.has(join(dir, 'features'))
      level = internLevel(snapshot, isFeature ? 'domain' : 'unit', segments[index], dir, level)
      index++
      isLoose = false
      if (!isFeature || segments[index] !== 'features' || index === segments.length - 1) break
      featuresFolder = join(dir, 'features')
      index++
      isLoose = true
    }
    const rest = segments.slice(index)
    const isUnitEntry = level.kind === 'unit' && rest.length === 1 && basename(rest[0], extname(rest[0])) === level.name
    const isFeatureIndex = !isLoose && level.kind === 'domain' && rest.length === 1 && /^index\.[jt]sx?$/.test(rest[0])
    result = {
      level,
      placement: isUnitEntry ? level.parent : level,
      inFeatures: true,
      inCommon: false,
      commonFolder: null,
      isLoose,
      isUnitEntry,
      isFeatureIndex,
    }
  }

  snapshot.fileLevels.set(file, result)
  return result
}

export const isAncestorOrSelf = (ancestor, level) => {
  let current = level
  while (current && current.depth > ancestor.depth) current = current.parent
  return current === ancestor
}

export const isStrictDescendant = (level, ancestor) => level !== ancestor && isAncestorOrSelf(ancestor, level)

export const closestCommonAncestor = levels =>
  levels.reduce((a, b) => {
    let left = a
    let right = b
    while (left.depth > right.depth) left = left.parent
    while (right.depth > left.depth) right = right.parent
    while (left !== right) {
      left = left.parent
      right = right.parent
    }
    return left
  })

export const resolveImport = (snapshot, files, specifier, fromFile) => {
  let base
  if (specifier.startsWith('@/')) base = join(snapshot.srcDir, specifier.slice(2))
  else if (specifier.startsWith('./') || specifier.startsWith('../')) base = resolve(dirname(fromFile), specifier)
  else return null

  for (const suffix of RESOLVE_SUFFIXES) {
    if (files.has(base + suffix)) return base + suffix
  }
  return null
}
