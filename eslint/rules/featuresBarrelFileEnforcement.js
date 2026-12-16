import { existsSync } from 'fs'
import { join, resolve } from 'path'

import { getFeatureSettings, isInside } from '../lib/project.js'

export const featuresBarrelFileEnforcement = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Imports from @/features/ outside of src/features must go through an index.ts barrel file',
    },
    schema: [],
    messages: {
      mustUseFeatureIndex: 'Import "@/features/{{imported}}" must go through an index.ts barrel file.',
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
      const hasIndex = ['index.ts', 'index.tsx', 'index.js'].some(file => existsSync(join(importAbsPath, file)))

      if (!hasIndex) context.report({ node, messageId: 'mustUseFeatureIndex', data: { imported: importRelative } })
    }

    return {
      ImportDeclaration: node => check(node, node.source),
      ExportNamedDeclaration: node => check(node, node.source),
      ExportAllDeclaration: node => check(node, node.source),
      ImportExpression: node => check(node, node.source),
    }
  },
}
