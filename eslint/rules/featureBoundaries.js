import { basename } from 'path'

import { ALL_EXPORTS } from '../lib/extractModuleInfo.js'
import {
  clampForComponent,
  describeDestination,
  describeUsers,
  getAnalysis,
  getLocation,
  getUsers,
  suggestDestination,
} from '../lib/placement.js'
import { closestCommonAncestor, getFileLevel, isAncestorOrSelf, isInside, isPageUnit } from '../lib/project.js'

export const featureBoundaries = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Imports inside src/features must come from the same feature or an ancestor; shared code goes to the closest common ancestor',
    },
    schema: [],
    messages: {
      notAncestor:
        '"{{consumer}}" can\'t import {{module}} from "{{owner}}", which is not one of its ancestors. Closest common ancestor of its users ({{users}}) is "{{ancestor}}" → move it to {{destination}}',
      featureIndex:
        '"{{consumer}}" can\'t import feature "{{feature}}" through its index.ts. A feature\'s index.ts is only for routes and setup.',
      pageImport:
        '"{{consumer}}" can\'t import {{page}}: it is the entry point of "{{feature}}", and only that feature\'s index.ts may import it. Shared parts of a page belong in their own component.',
    },
  },
  create(context) {
    return {
      Program() {
        const { snapshot, file, analysis } = getAnalysis(context)
        if (!isInside(snapshot.featuresDir, file)) return
        const fileLevel = getFileLevel(snapshot, file)
        if (fileLevel.level.kind === 'root' || fileLevel.isFeatureIndex) return

        for (const entry of analysis.edges.get(file) ?? []) {
          if (!entry.target) continue
          const targetLevel = getFileLevel(snapshot, entry.target)
          if (!targetLevel.inFeatures) continue
          const loc = getLocation(context, entry.start, entry.end)

          if (targetLevel.isFeatureIndex) {
            context.report({ loc, messageId: 'featureIndex', data: { consumer: fileLevel.level.label, feature: targetLevel.level.label } })
            continue
          }

          if (targetLevel.isUnitEntry && isPageUnit(targetLevel.level)) {
            context.report({
              loc,
              messageId: 'pageImport',
              data: { consumer: fileLevel.level.label, page: targetLevel.level.name, feature: targetLevel.placement.label },
            })
            continue
          }

          if (isAncestorOrSelf(targetLevel.placement, fileLevel.level)) continue

          const users = getUsers(analysis, entry.target, entry.names)
          users.add(file)
          const ancestor = clampForComponent(
            entry.target,
            closestCommonAncestor([...users].map(user => getFileLevel(snapshot, user).level))
          )
          const exportNames = analysis.files.get(entry.target).info.exports.map(({ name }) => name)
          const names = entry.names === ALL_EXPORTS ? exportNames : entry.names
          const usedElsewhere = exportNames.some(name => !names.includes(name) && getUsers(analysis, entry.target, [name]).size > 0)
          const destination = suggestDestination(snapshot, entry.target, ancestor, { names, isSplit: usedElsewhere })

          context.report({
            loc,
            messageId: 'notAncestor',
            data: {
              consumer: fileLevel.level.label,
              module: basename(entry.target),
              owner: targetLevel.placement.label,
              users: describeUsers(users),
              ancestor: ancestor.label,
              destination: describeDestination(snapshot, analysis, destination),
            },
          })
        }
      },
    }
  },
}
