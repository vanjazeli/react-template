import { basename, resolve } from 'path'

import { describeFile } from '../lib/fileStructure.js'
import { getFeatureSettings, getSnapshot } from '../lib/project.js'

const HOOK_NAME = /^use[A-Z0-9]/
const CAMEL_CASE = /^[a-z][A-Za-z0-9]*$/
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
const UPPER_CASE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/
const FUNCTION_TYPES = ['ArrowFunctionExpression', 'FunctionExpression']
const TYPE_DECLARATIONS = ['TSTypeAliasDeclaration', 'TSInterfaceDeclaration', 'TSEnumDeclaration']

const KIND_LABELS = { component: 'component', consts: 'const', hooks: 'hook', types: 'type', utils: 'function' }
const ROLE_CONTENT = {
  consts: 'exported UPPER_CASE constants',
  hooks: 'exported hooks (useCamelCase functions that call other hooks)',
  types: 'exported types (…T) and enums (…E)',
  utils: 'camelCase functions',
}

const toUpperSnakeCase = name => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()

const expectedExportNames = (role, base) => {
  if (role === 'consts') return [toUpperSnakeCase(base)]
  if (role === 'types') return [`${base}T`, `${base}E`]
  return [base]
}

const kindOfFunction = name => {
  if (HOOK_NAME.test(name)) return 'hooks'
  if (PASCAL_CASE.test(name)) return 'component'
  return 'utils'
}

const collectDeclarations = statement => {
  const exported = statement.type === 'ExportNamedDeclaration'
  const node = exported ? statement.declaration : statement
  if (!node) return null
  if (TYPE_DECLARATIONS.includes(node.type)) return [{ name: node.id.name, kind: 'types', exported, node, fn: null }]
  if (node.type === 'FunctionDeclaration' && node.id) {
    return [{ name: node.id.name, kind: kindOfFunction(node.id.name), exported, node, fn: node }]
  }
  if (node.type === 'VariableDeclaration') {
    return node.declarations.map(declarator => {
      const name = declarator.id.type === 'Identifier' ? declarator.id.name : '(destructured)'
      const isFunction = FUNCTION_TYPES.includes(declarator.init?.type)
      return {
        name,
        kind: isFunction ? kindOfFunction(name) : 'consts',
        exported,
        node: declarator,
        fn: isFunction ? declarator.init : null,
        isConst: node.kind === 'const',
      }
    })
  }
  return null
}

const callsHook = node => {
  const stack = [node.body]
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current || typeof current.type !== 'string') continue
    if (current.type === 'CallExpression') {
      const { callee } = current
      const name = callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' ? callee.property.name : null
      if (name === 'use' || HOOK_NAME.test(name ?? '')) return true
    }
    for (const [key, value] of Object.entries(current)) {
      if (key === 'parent') continue
      if (Array.isArray(value)) stack.push(...value)
      else if (value && typeof value === 'object') stack.push(value)
    }
  }
  return false
}

const describeDeclaration = ({ kind, name }) => `${KIND_LABELS[kind]} "${name}"`

export const fileContent = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Component, hooks, utils, consts and types files in src/common and src/features only hold the kind of code their name says',
    },
    schema: [],
    messages: {
      componentContent: '{{file}} only holds imports and `export const {{name}} = (…) => …`. Move {{what}} to {{destination}}.',
      missingComponent: '{{file}} must export its component: `export const {{name}} = (…) => …`.',
      inlineProps: 'The props type of {{name}} is written inline → declare it as {{name}}PropsT in {{name}}.types.ts.',
      wrongContent: "{{what}} doesn't belong in a .{{role}}.ts file, which only holds {{content}} → move it to {{destination}}.",
      notExported: '{{what}} must be exported: a .{{role}}.ts file only holds {{content}}.',
      sideEffect: 'Only imports and declarations are allowed at the top level of {{file}}.',
      exportList: "Export where you declare: `export { … }` and re-exports are only allowed in a feature's index.ts.",
      hookWithoutHook: '{{name}} calls no hook, so it is not a hook → rename it without "use" and move it to a .utils.ts file.',
      nameCase: '"{{name}}" must be {{format}} in a .{{role}}.ts file.',
      oneExport: '{{file}} holds a single export, {{expected}}. Move {{names}} to their own files.',
      exportName: '{{file}} must export {{expected}}, named after the file, not "{{name}}".',
    },
  },
  create(context) {
    const file = resolve(context.filename)
    const snapshot = getSnapshot(getFeatureSettings(context))
    const structure = describeFile(snapshot, file)
    if (!structure.inScope || structure.problems.length > 0 || (!structure.isComponentMain && !structure.role)) return {}

    const fileName = basename(file)
    const report = (node, messageId, data = {}) => context.report({ node, messageId, data: { file: fileName, ...data } })

    const checkComponent = (program, declarations) => {
      const name = structure.componentName
      let component = null
      for (const declaration of declarations) {
        if (declaration.name === name && declaration.exported && declaration.fn && declaration.isConst) {
          component = declaration
          continue
        }
        const destination = declaration.kind === 'component' ? 'its own component folder' : `${name}.${declaration.kind}.ts`
        report(declaration.node, 'componentContent', { name, what: describeDeclaration(declaration), destination })
      }
      if (!component) {
        report(program, 'missingComponent', { name })
        return
      }
      for (const param of component.fn.params) {
        const annotation = (param.type === 'AssignmentPattern' ? param.left : param).typeAnnotation?.typeAnnotation
        if (annotation?.type === 'TSTypeLiteral' || annotation?.type === 'TSIntersectionType') {
          report(annotation, 'inlineProps', { name })
        }
      }
    }

    const checkRoleFile = declarations => {
      const { role } = structure
      const content = ROLE_CONTENT[role]
      for (const declaration of declarations) {
        const what = describeDeclaration(declaration)
        if (declaration.kind !== role) {
          const destination = declaration.kind === 'component' ? 'its own component folder' : `a .${declaration.kind}.ts file`
          report(declaration.node, 'wrongContent', { what, role, content, destination })
          continue
        }
        if (!declaration.exported && role !== 'utils') {
          report(declaration.node, 'notExported', { what, role, content })
          continue
        }
        if (role === 'consts' && !UPPER_CASE.test(declaration.name)) {
          report(declaration.node, 'nameCase', { name: declaration.name, format: 'UPPER_CASE', role })
        }
        if (role === 'consts' && !declaration.isConst) {
          report(declaration.node, 'notExported', { what, role, content })
        }
        if (role === 'utils' && !CAMEL_CASE.test(declaration.name)) {
          report(declaration.node, 'nameCase', { name: declaration.name, format: 'camelCase', role })
        }
        if (role === 'hooks' && !callsHook(declaration.fn)) {
          report(declaration.node, 'hookWithoutHook', { name: declaration.name })
        }
      }

      if (!structure.exportBase) return
      const exported = declarations.filter(declaration => declaration.exported && declaration.kind === role)
      const expected = expectedExportNames(role, structure.exportBase)
      const main = exported.find(declaration => expected.includes(declaration.name))
      const others = exported.filter(declaration => declaration !== main)
      if (!main && exported.length === 1) {
        report(exported[0].node, 'exportName', { expected: expected.join(' or '), name: exported[0].name })
      } else if (others.length > 0) {
        report(others[0].node, 'oneExport', {
          expected: main ? main.name : expected.join(' or '),
          names: others.map(declaration => declaration.name).join(', '),
        })
      }
    }

    return {
      Program(program) {
        const declarations = []
        for (const statement of program.body) {
          if (statement.type === 'ImportDeclaration') continue
          if (statement.type === 'ExportNamedDeclaration' && !statement.declaration) {
            report(statement, 'exportList')
            continue
          }
          if (statement.type === 'ExportAllDeclaration') {
            report(statement, 'exportList')
            continue
          }
          const found = collectDeclarations(statement)
          if (found) declarations.push(...found)
          else report(statement, 'sideEffect')
        }
        if (structure.isComponentMain) checkComponent(program, declarations)
        else checkRoleFile(declarations)
      },
    }
  },
}
