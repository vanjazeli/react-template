import { basename, extname, join, relative, resolve, sep } from 'path'

import {
  getFeatureInfo,
  getFeatureSettings,
  getFeaturesFolderChildren,
  getFileLevel,
  getSnapshot,
  isGroupName,
  isInside,
} from '../lib/project.js'

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
const GROUP = /^\([a-z0-9]+(?:-[a-z0-9]+)*\)$/

export const featureStructure = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Every folder in src/features must be a feature (kebab-case, with features/), a component (PascalCase) or a (group); every leaf has a <Name>Page',
    },
    schema: [],
    messages: {
      looseFile:
        "Files can't sit directly in a features/ folder ({{folder}}). Put this file in a feature folder (kebab-case, with its own features/) or in a component folder (PascalCase).",
      looseFileInGroup:
        "Files can't sit directly in a group folder ({{folder}}). Put this file in a component or feature folder inside the group.",
      topLevelNotFeature: '"{{name}}" sits directly in src/features, so it must be a feature: kebab-case, with its own features/ folder.',
      featureNotKebabCase: '"{{name}}" has a features/ folder, so it is a feature, and feature folders must be kebab-case.',
      componentNotPascalCase:
        '"{{name}}" has no features/ folder, so it is a component folder, and component folders must be PascalCase. If it is meant to be a feature, give it a features/ folder.',
      mixedFeaturesFolder:
        '{{folder}} mixes features ({{features}}) with component folders ({{components}}). A features/ folder holds either child features or the components of one leaf feature, not both.',
      groupNotKebabCase: 'Group folder "{{name}}" must be kebab-case inside parentheses, e.g. "(side-panels)".',
      nestedGroup: 'Group folder "{{name}}" is inside another group. Groups only sit directly in a features/ folder and can\'t be nested.',
      missingPage:
        'Leaf feature "{{feature}}" has no {{page}}. Every leaf has one entry component named after the feature: {{folder}}/{{page}}/{{page}}.tsx',
      indexOutsideFeatureRoot:
        'index.ts is only allowed at the root of a feature. Import components from their main file (e.g. HomePanel/HomePanel.tsx), not through a barrel.',
    },
  },
  create(context) {
    return {
      Program() {
        const snapshot = getSnapshot(getFeatureSettings(context))
        const file = resolve(context.filename)
        if (!isInside(snapshot.featuresDir, file)) return

        const loc = { line: 1, column: 0 }
        const display = path => `src/${relative(snapshot.srcDir, path).split(sep).join('/')}`
        const report = (messageId, data) => context.report({ loc, messageId, data })
        const isFeatureDir = dir => snapshot.dirs.has(join(dir, 'features'))

        const fileLevel = getFileLevel(snapshot, file)
        if (/^index\.[jt]sx?$/.test(basename(file)) && !fileLevel.isFeatureIndex && !fileLevel.isLoose) {
          report('indexOutsideFeatureRoot', {})
        }

        const segments = relative(snapshot.featuresDir, file).split(sep)
        let featuresFolder = snapshot.featuresDir
        let container = featuresFolder
        let isInGroup = false
        let index = 0
        while (index < segments.length) {
          const name = segments[index]
          if (index === segments.length - 1) {
            report(isInGroup ? 'looseFileInGroup' : 'looseFile', { folder: display(container) })
            return
          }

          if (isGroupName(name)) {
            if (isInGroup) report('nestedGroup', { name })
            else if (!GROUP.test(name)) report('groupNotKebabCase', { name })
            container = join(container, name)
            isInGroup = true
            index++
            continue
          }

          const dir = join(container, name)
          const isFeature = isFeatureDir(dir)

          if (featuresFolder === snapshot.featuresDir && !isFeature) {
            report('topLevelNotFeature', { name })
            return
          }
          if (isFeature && !KEBAB_CASE.test(name)) report('featureNotKebabCase', { name })

          if (!isFeature) {
            if (!PASCAL_CASE.test(name)) report('componentNotPascalCase', { name })
            const children = getFeaturesFolderChildren(snapshot, featuresFolder)
            const features = children.filter(child => child.isFeature).map(child => child.name)
            if (features.length > 0) {
              report('mixedFeaturesFolder', {
                folder: display(featuresFolder),
                features: features.join(', '),
                components: children
                  .filter(child => !child.isFeature)
                  .map(child => child.name)
                  .join(', '),
              })
              return
            }
            const isMainFile = segments.length === index + 2 && basename(segments[index + 1], extname(segments[index + 1])) === name
            const feature = fileLevel.level.parent
            if (isMainFile && feature) {
              const { pageName } = getFeatureInfo(snapshot, feature)
              if (!children.some(child => child.name === pageName)) {
                report('missingPage', { feature: feature.label, page: pageName, folder: display(featuresFolder) })
              }
            }
            return
          }

          if (segments[index + 1] !== 'features' || index + 2 >= segments.length) return
          featuresFolder = join(dir, 'features')
          container = featuresFolder
          isInGroup = false
          index += 2
        }
      },
    }
  },
}
