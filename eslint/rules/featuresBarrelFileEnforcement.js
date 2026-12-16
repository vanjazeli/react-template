import { existsSync } from 'fs'
import { dirname, join, relative, resolve, sep } from 'path'

import { getFeatureSettings, isInside } from '../lib/project.js'

const INDEX_FILES = ['index.ts', 'index.tsx', 'index.js', 'index.jsx']

const isFeatureWithIndex = dir => existsSync(join(dir, 'features')) && INDEX_FILES.some(file => existsSync(join(dir, file)))

export const featuresBarrelFileEnforcement = {
  meta: {
    type: 'problem',
    docs: {
      description: "Imports from @/features/ outside of src/features must go through a feature's index.ts",
    },
    schema: [],
    messages: {
      mustUseFeatureIndex: 'Import "@/features/{{imported}}" must go through a feature\'s index.ts{{hint}}.',
    },
  },
  create(context) {
    const { srcDir } = getFeatureSettings(context)
    const featuresDir = join(srcDir, 'features')
    if (isInside(featuresDir, resolve(context.filename))) return {}

    const check = (node, source) => {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return
      const importPath = source.value
      if (!importPath.startsWith('@/features/')) return

      const importRelative = importPath.slice('@/features/'.length)
      const normalizedImport = importRelative.replace(/\/index(\.[a-z]+)?$/i, '')
      const importAbsPath = join(featuresDir, ...normalizedImport.split('/'))
      if (isFeatureWithIndex(importAbsPath)) return

      let closest = dirname(importAbsPath)
      while (isInside(featuresDir, closest) && !isFeatureWithIndex(closest)) closest = dirname(closest)
      const hint = isInside(featuresDir, closest)
        ? ` (closest one: "@/features/${relative(featuresDir, closest).split(sep).join('/')}")`
        : ''

      context.report({ node, messageId: 'mustUseFeatureIndex', data: { imported: importRelative, hint } })
    }

    return {
      ImportDeclaration: node => check(node, node.source),
      ExportNamedDeclaration: node => check(node, node.source),
      ExportAllDeclaration: node => check(node, node.source),
      ImportExpression: node => check(node, node.source),
    }
  },
}
