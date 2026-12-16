import { describeDestination, getAnalysis, suggestDestination } from '../lib/placement.js'
import { getFeatureInfo, getFileLevel, isInside, isPageUnit, resolveImport } from '../lib/project.js'

const specifierName = node => node.name ?? node.value

const childFeatureOf = (feature, level) => {
  let current = level
  while (current && current.parent !== feature) current = current.parent
  return current?.kind === 'domain' ? current : null
}

export const featureBarrels = {
  meta: {
    type: 'problem',
    docs: {
      description: "A feature's index.ts only re-exports the feature's own code; a leaf's index.ts also exports its <Name>Page",
    },
    schema: [],
    messages: {
      onlyNamedReExports:
        "The index.ts of \"{{feature}}\" may only contain named re-exports (export { … } from '…') of the feature's own code.",
      outsideFeature:
        'The index.ts of "{{feature}}" can\'t re-export "{{source}}": it is outside this feature. A feature only exposes its own code.',
      childFeature:
        'The index.ts of "{{feature}}" can\'t re-export "{{source}}": it belongs to the child feature "{{child}}". Export it from that feature\'s own index.ts.',
      privateFile:
        'The index.ts of "{{feature}}" can\'t re-export "{{source}}": it is private to the component "{{component}}". To expose it, move it to the feature\'s level: {{destination}}',
      emptyIndex:
        'The index.ts of "{{feature}}" exports nothing. Remove it, or use it to export the feature\'s own code (e.g. its layout).',
      missingPageExport: 'The index.ts of leaf feature "{{feature}}" must export its page: export { {{page}} } from \'{{pageSpecifier}}\'',
      missingIndex: 'Leaf feature "{{feature}}" needs an index.ts containing: export { {{page}} } from \'{{pageSpecifier}}\'',
    },
  },
  create(context) {
    return {
      Program(program) {
        const { snapshot, file, analysis } = getAnalysis(context)
        if (!isInside(snapshot.featuresDir, file)) return
        const fileLevel = getFileLevel(snapshot, file)

        if (fileLevel.isUnitEntry && isPageUnit(fileLevel.level)) {
          const feature = fileLevel.placement
          const info = getFeatureInfo(snapshot, feature)
          if (!info.indexFile) {
            context.report({
              loc: { line: 1, column: 0 },
              messageId: 'missingIndex',
              data: { feature: feature.label, page: info.pageName, pageSpecifier: info.pageSpecifier },
            })
          }
          return
        }

        if (!fileLevel.isFeatureIndex) return
        const feature = fileLevel.level
        const info = getFeatureInfo(snapshot, feature)
        const data = { feature: feature.label, page: info.pageName, pageSpecifier: info.pageSpecifier }
        const firstLine = { loc: { line: 1, column: 0 } }

        let exportsPage = false
        for (const statement of program.body) {
          if (statement.type !== 'ExportNamedDeclaration' || !statement.source) {
            context.report({ node: statement, messageId: 'onlyNamedReExports', data })
            continue
          }
          const source = statement.source.value
          const target = resolveImport(snapshot, analysis.files, source, file)
          if (!target || !isInside(feature.dir, target)) {
            context.report({ node: statement, messageId: 'outsideFeature', data: { ...data, source } })
            continue
          }

          const targetLevel = getFileLevel(snapshot, target)
          if (targetLevel.placement !== feature) {
            const child = childFeatureOf(feature, targetLevel.placement)
            if (child) {
              context.report({ node: statement, messageId: 'childFeature', data: { ...data, source, child: child.label } })
            } else {
              const names = statement.specifiers.map(specifier => specifierName(specifier.local))
              const destination = suggestDestination(snapshot, target, feature, { names })
              context.report({
                node: statement,
                messageId: 'privateFile',
                data: {
                  ...data,
                  source,
                  component: targetLevel.level.name,
                  destination: describeDestination(snapshot, analysis, destination),
                },
              })
            }
            continue
          }

          const isPageEntry = targetLevel.isUnitEntry && isPageUnit(targetLevel.level)
          if (isPageEntry && statement.specifiers.some(specifier => specifierName(specifier.exported) === info.pageName)) {
            exportsPage = true
          }
        }

        if (info.isLeaf && !exportsPage) context.report({ ...firstLine, messageId: 'missingPageExport', data })
        else if (!info.isLeaf && program.body.length === 0) context.report({ ...firstLine, messageId: 'emptyIndex', data })
      },
    }
  },
}
