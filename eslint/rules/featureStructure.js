import { join, relative, resolve, sep } from 'path'

import { getFeatureSettings, getSnapshot, isInside } from '../lib/project.js'

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/

export const featureStructure = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Every folder in src/features must be either a feature (kebab-case, with features/) or a component (PascalCase)',
    },
    schema: [],
    messages: {
      looseFile:
        "Files can't sit directly in a features/ folder ({{folder}}). Put this file in a feature folder (kebab-case, with its own features/) or in a component folder (PascalCase).",
      topLevelNotFeature: '"{{name}}" sits directly in src/features, so it must be a feature: kebab-case, with its own features/ folder.',
      featureNotKebabCase: '"{{name}}" has a features/ folder, so it is a feature, and feature folders must be kebab-case.',
      componentNotPascalCase:
        '"{{name}}" has no features/ folder, so it is a component folder, and component folders must be PascalCase. If it is meant to be a feature, give it a features/ folder.',
      mixedFeaturesFolder:
        '{{folder}} mixes features ({{features}}) with component folders ({{components}}). A features/ folder holds either child features or the components of one leaf feature, not both.',
    },
  },
  create(context) {
    return {
      Program() {
        const snapshot = getSnapshot(getFeatureSettings(context))
        const file = resolve(context.filename)
        if (!isInside(snapshot.featuresDir, file)) return

        const loc = { line: 1, column: 0 }
        const display = path => relative(snapshot.srcDir, path).split(sep).join('/') || '.'
        const report = (messageId, data) => context.report({ loc, messageId, data })
        const isFeatureDir = dir => snapshot.dirs.has(join(dir, 'features'))

        const segments = relative(snapshot.featuresDir, file).split(sep)
        let featuresFolder = snapshot.featuresDir
        let index = 0
        while (index < segments.length) {
          const name = segments[index]
          if (index === segments.length - 1) {
            report('looseFile', { folder: `src/${display(featuresFolder)}` })
            return
          }

          const dir = join(featuresFolder, name)
          const isFeature = isFeatureDir(dir)
          const isTopLevel = featuresFolder === snapshot.featuresDir

          if (isTopLevel && !isFeature) {
            report('topLevelNotFeature', { name })
            return
          }
          if (isFeature && !KEBAB_CASE.test(name)) report('featureNotKebabCase', { name })

          if (!isFeature) {
            if (!PASCAL_CASE.test(name)) report('componentNotPascalCase', { name })
            const siblings = (snapshot.children.get(featuresFolder) ?? []).filter(child => child.isDirectory)
            const features = siblings.filter(child => isFeatureDir(join(featuresFolder, child.name))).map(child => child.name)
            if (features.length > 0) {
              const components = siblings.filter(child => !features.includes(child.name)).map(child => child.name)
              report('mixedFeaturesFolder', {
                folder: `src/${display(featuresFolder)}`,
                features: features.join(', '),
                components: components.join(', '),
              })
            }
            return
          }

          if (segments[index + 1] !== 'features' || index + 2 >= segments.length) return
          featuresFolder = join(dir, 'features')
          index += 2
        }
      },
    }
  },
}
