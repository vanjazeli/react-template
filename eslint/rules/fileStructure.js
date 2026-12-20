import { basename, join, relative, resolve, sep } from 'path'

import { extractModuleInfo } from '../lib/extractModuleInfo.js'
import { describeFile } from '../lib/fileStructure.js'
import { getFeatureSettings, getSnapshot, isInside, resolveImport } from '../lib/project.js'

const EXCLUDED_FILES = ['routeTree.gen.ts']

export const fileStructure = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Files in src/common and src/features follow fixed folder and file names, JSX lives only in component main files, and private files stay private',
    },
    schema: [],
    messages: {
      looseCommonFile:
        "Files can't sit directly in src/common. Put it in api/, components/, providers/, consts/, hooks/, types/ or utils/.",
      invalidCommonEntry:
        '"{{name}}" is not allowed in src/common. Only api/, components/, providers/, consts/, hooks/, types/ and utils/ are.',
      invalidFeatureEntry:
        '"{{name}}" is not allowed in a feature folder. Only api/, components/, consts/, features/, hooks/, types/, utils/ and index.ts are.',
      invalidAtomicFolder: '"{{name}}" is not allowed in components/. Only atoms/, molecules/, organisms/ and templates/ are.',
      looseComponentFile: 'Components live in their own folder: put this file in X/X.tsx.',
      componentFolderNotPascalCase: 'Component folder "{{name}}" must be PascalCase.',
      invalidComponentFile: 'A component folder only holds {{list}}. Every file is named after the folder "{{name}}".',
      roleFileName: 'Files in {{role}}/ live in a folder named after them: {{example}}.',
      flatRoleFileName: 'Files in {{role}}/ sit directly in it (or in a group folder) and are named {{example}}.',
      moduleFolderName:
        'Folder "{{name}}" in {{role}}/ is a module folder and must be named {{example}}, after its main file. If it only groups files, name it "({{name}})".',
      nestedModule: 'Module folder "{{name}}" in {{role}}/ can only hold files, not folders.',
      invalidModuleFile:
        'Module folder "{{name}}" only holds {{name}}.{{role}}.ts and its private {{name}}.consts.ts, {{name}}.hooks.ts, {{name}}.types.ts or {{name}}.utils.ts.',
      missingModuleMain: 'Module folder "{{name}}" has no main file {{name}}.{{role}}.ts.',
      groupNotKebabCase: 'Group folder "{{name}}" must be kebab-case inside parentheses, e.g. "(side-panels)".',
      tsxWithoutJsx: '{{file}} has no JSX → rename it to .ts.',
      jsxOutsideComponent: 'JSX is only allowed in a component main file (X/X.tsx). Move it into a component or rename this file to .ts.',
      apiFileName: 'Operations live in a folder named after them: {{example}}, where <Method> is one of {{methods}}.',
      operationFolderName:
        'Operation folder "{{name}}" must be named use<Method><Name>, where <Method> is one of {{methods}}, e.g. useGetUser.',
      invalidOperationFile:
        'Operation folder "{{name}}" only holds {{name}}.api.ts and its {{name}}.consts.ts, {{name}}.types.ts, {{name}}.handler.ts or {{name}}.utils.ts.',
      handlerImport: "{{file}} is an MSW handler and is loaded automatically. Don't import it.",
      apiImport:
        "{{file}} can only be used from a .hooks.ts file. Call it in this component's X.hooks.ts (or a hooks/ file) and use that hook instead.",
      privateFile: '{{file}} is private to {{folder}}: only files in that folder can import it.',
    },
  },
  create(context) {
    const file = resolve(context.filename)
    const snapshot = getSnapshot(getFeatureSettings(context))
    if (!isInside(snapshot.srcDir, file) || EXCLUDED_FILES.includes(basename(file))) return {}

    const display = path => `src/${relative(snapshot.srcDir, path).split(sep).join('/')}`
    const sourceCode = context.sourceCode
    let hasJsx = false
    const isTsxChecked = structure => structure.inScope || ['routes', 'setup'].some(folder => isInside(join(snapshot.srcDir, folder), file))

    return {
      'JSXElement, JSXFragment'() {
        hasJsx = true
      },
      'Program:exit'() {
        const structure = describeFile(snapshot, file)
        const loc = { line: 1, column: 0 }

        if (structure.inScope) {
          for (const { messageId, data } of structure.problems) context.report({ loc, messageId, data })
          if (hasJsx && !structure.isComponentMain && structure.problems.length === 0)
            context.report({ loc, messageId: 'jsxOutsideComponent' })
        }
        if (isTsxChecked(structure) && file.endsWith('.tsx') && !hasJsx) {
          context.report({ loc, messageId: 'tsxWithoutJsx', data: { file: basename(file) } })
        }

        const { imports } = extractModuleInfo(file, sourceCode.text)
        for (const { specifier, start, end } of imports) {
          const target = resolveImport(snapshot, snapshot.files, specifier, file)
          if (!target) continue
          const targetStructure = describeFile(snapshot, target)
          const report = (messageId, data = {}) =>
            context.report({
              loc: { start: sourceCode.getLocFromIndex(start), end: sourceCode.getLocFromIndex(end) },
              messageId,
              data: { file: basename(target), ...data },
            })
          if (targetStructure.role === 'handler') report('handlerImport')
          else if (targetStructure.role === 'api' && structure.role !== 'hooks') report('apiImport')
          else if (targetStructure.privateDir && !isInside(targetStructure.privateDir, file)) {
            report('privateFile', { folder: display(targetStructure.privateDir) })
          }
        }
      },
    }
  },
}
