import { basename } from 'path'

import { describeDestination, describeUsers, getAnalysis, getLocation, suggestDestination } from '../lib/placement.js'
import { isStrictDescendant } from '../lib/project.js'

export const featurePlacement = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Code must live in the closest common ancestor of the files that use it, not higher up',
    },
    schema: [],
    messages: {
      moveFile: '{{module}} lives in "{{owner}}" but is only used under "{{target}}" (by {{users}}) → move it to {{destination}}',
      moveExport:
        '"{{name}}" lives in "{{owner}}" but is only used under "{{target}}" (by {{users}}) → split it out of {{module}} into {{destination}}',
    },
  },
  create(context) {
    return {
      Program() {
        const { snapshot, file, analysis } = getAnalysis(context)
        const placement = analysis.placements.get(file)
        if (!placement) return
        const module = basename(file)
        const owner = placement.placement.label

        if (placement.fileTarget) {
          const [first] = placement.exports
          const users = new Set(placement.exports.flatMap(exported => [...exported.users]))
          const destination = suggestDestination(snapshot, file, placement.fileTarget, {
            names: placement.exports.map(({ name }) => name),
          })
          context.report({
            loc: getLocation(context, first.start, first.end),
            messageId: 'moveFile',
            data: {
              module,
              owner,
              target: placement.fileTarget.label,
              users: describeUsers(users),
              destination: describeDestination(snapshot, analysis, destination),
            },
          })
          return
        }

        for (const exported of placement.exports) {
          if (!isStrictDescendant(exported.target, placement.placement)) continue
          const destination = suggestDestination(snapshot, file, exported.target, { names: [exported.name], isSplit: true })
          context.report({
            loc: getLocation(context, exported.start, exported.end),
            messageId: 'moveExport',
            data: {
              name: exported.name,
              module,
              owner,
              target: exported.target.label,
              users: describeUsers(exported.users),
              destination: describeDestination(snapshot, analysis, destination),
            },
          })
        }
      },
    }
  },
}
