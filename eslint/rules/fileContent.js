import { basename, resolve } from 'path'

import { describeFile, OPERATION_NAME } from '../lib/fileStructure.js'
import { getFeatureSettings, getSnapshot } from '../lib/project.js'

const HOOK_NAME = /^use[A-Z0-9]/
const CAMEL_CASE = /^[a-z][A-Za-z0-9]*$/
const PASCAL_CASE = /^[A-Z][A-Za-z0-9]*$/
const UPPER_CASE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/
const FUNCTION_TYPES = ['ArrowFunctionExpression', 'FunctionExpression']
const TYPE_DECLARATIONS = ['TSTypeAliasDeclaration', 'TSInterfaceDeclaration', 'TSEnumDeclaration']

const QUERY_METHODS = ['Get', 'Head', 'Options']
const QUERY_HOOKS = ['useQuery', 'useInfiniteQuery', 'useSuspenseQuery', 'useSuspenseInfiniteQuery']
const MUTATION_HOOKS = ['useMutation']

const OPERATION_TYPE = /(Dto|Body|Params|Props)T$/
const MSW_HANDLER_FACTORY = 'createMswHandler'
const REQUEST_CLIENT = 'requestClient'
const REQUEST_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

const isUrlConstant = node => node?.type === 'Identifier' && node.name.endsWith('_URL')

const isUrlExpression = node =>
  isUrlConstant(node) || (node?.type === 'TemplateLiteral' && node.quasis[0].value.cooked === '' && isUrlConstant(node.expressions[0]))

const isRequestCall = (name, call) =>
  REQUEST_METHODS.includes(name) &&
  call.callee.type === 'MemberExpression' &&
  call.callee.object.type === 'Identifier' &&
  call.callee.object.name === REQUEST_CLIENT

const expectedOperationType = (operation, suffix) => {
  const name = operation.slice('use'.length)
  return suffix === 'Props' ? `Use${name}PropsT` : `${name}${suffix}T`
}

const KIND_LABELS = { component: 'component', consts: 'const', hooks: 'hook', types: 'type', utils: 'function' }
const ROLE_CONTENT = {
  api: 'one exported operation hook, use<Method><Name>, named after the file',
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

const kindOfRole = role => (role === 'api' ? 'hooks' : role)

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

const calleeName = ({ callee }) => {
  if (callee.type === 'Identifier') return callee.name
  if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') return callee.property.name
  return ''
}

const findCalls = (node, matches) => {
  const calls = []
  const stack = [node.body]
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current || typeof current.type !== 'string') continue
    if (current.type === 'CallExpression' && matches(calleeName(current), current)) calls.push(current)
    for (const [key, value] of Object.entries(current)) {
      if (key === 'parent') continue
      if (Array.isArray(value)) stack.push(...value)
      else if (value && typeof value === 'object') stack.push(value)
    }
  }
  return calls
}

const callsHook = node => findCalls(node, name => name === 'use' || HOOK_NAME.test(name)).length > 0

const findQueryKey = call => {
  const [options] = call.arguments
  if (options?.type !== 'ObjectExpression') return null
  return options.properties.find(
    property => property.type === 'Property' && property.key.type === 'Identifier' && property.key.name === 'queryKey'
  )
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
      operationHook: '{{name}} is a {{method}} operation, so it must call {{hooks}}.',
      queryKeyUrl:
        "The queryKey of {{name}} must be an array that starts with the operation's URL constant (…_URL), e.g. [GET_USER_URL, id].",
      handlerExport: '{{file}} only exports `handler` (one MSW handler or an array of them). Keep everything else private.',
      operationTypeName:
        '"{{name}}" must be named {{expected}}: operation types are <Operation>DtoT (response), <Operation>BodyT (request body), <Operation>ParamsT (query params) and Use<Operation>PropsT (hook props).',
      operationInlineProps: 'The props type of {{name}} is written inline → declare it as {{expected}} in {{name}}.types.ts.',
      requestUrl:
        'requestClient.{{method}}(…) in {{name}} must take its URL from a …_URL constant, e.g. GET_USER_URL or `${GET_USER_URL}/${id}`, not a hardcoded string.',
      handlerFactory: '`handler` must be built with createMswHandler(…), or be an array of createMswHandler(…) calls.',
      missingHandler: '{{file}} must export its mock: `export const handler = createMswHandler(…)`.',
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

    const checkOperation = declaration => {
      const method = OPERATION_NAME.exec(declaration.name)?.[1]
      if (!method || !declaration.fn) return
      const hooks = QUERY_METHODS.includes(method) ? QUERY_HOOKS : MUTATION_HOOKS
      const calls = findCalls(declaration.fn, name => hooks.includes(name))
      for (const param of declaration.fn.params) {
        const annotation = (param.type === 'AssignmentPattern' ? param.left : param).typeAnnotation?.typeAnnotation
        if (annotation && annotation.type !== 'TSTypeReference') {
          report(annotation, 'operationInlineProps', { name: declaration.name, expected: expectedOperationType(declaration.name, 'Props') })
        }
      }
      for (const request of findCalls(declaration.fn, isRequestCall)) {
        if (!isUrlExpression(request.arguments[0])) {
          report(request.arguments[0] ?? request, 'requestUrl', { name: declaration.name, method: calleeName(request) })
        }
      }
      if (calls.length === 0) {
        report(declaration.node, 'operationHook', { name: declaration.name, method, hooks: hooks.join(' or ') })
        return
      }
      if (hooks !== QUERY_HOOKS) return
      for (const call of calls) {
        const queryKey = findQueryKey(call)
        const first = queryKey?.value.type === 'ArrayExpression' ? queryKey.value.elements[0] : null
        if (first?.type === 'Identifier' && first.name.endsWith('_URL')) continue
        report(queryKey?.value ?? call, 'queryKeyUrl', { name: declaration.name })
      }
    }

    const checkHandler = (program, declarations) => {
      const exported = declarations.filter(declaration => declaration.exported)
      for (const declaration of exported) {
        if (declaration.name !== 'handler' || !declaration.isConst) {
          report(declaration.node, 'handlerExport')
          continue
        }
        const { init } = declaration.node
        const items = init?.type === 'ArrayExpression' ? init.elements : [init]
        const isFactoryCall = item => item?.type === 'CallExpression' && calleeName(item) === MSW_HANDLER_FACTORY
        if (items.length === 0 || !items.every(isFactoryCall)) report(init ?? declaration.node, 'handlerFactory')
      }
      if (!exported.some(declaration => declaration.name === 'handler')) report(program, 'missingHandler')
    }

    const checkRoleFile = declarations => {
      const { role } = structure
      const content = ROLE_CONTENT[role]
      for (const declaration of declarations) {
        const what = describeDeclaration(declaration)
        if (declaration.kind !== kindOfRole(role)) {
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
        if (role === 'api') checkOperation(declaration)
        if (role === 'types' && structure.isOperationFile) {
          const suffix = OPERATION_TYPE.exec(declaration.name)?.[1]
          const expected = suffix && expectedOperationType(structure.operation, suffix)
          if (expected && declaration.name !== expected) {
            report(declaration.node, 'operationTypeName', { name: declaration.name, expected })
          }
        }
      }

      if (!structure.exportBase) return
      const exported = declarations.filter(declaration => declaration.exported && declaration.kind === kindOfRole(role))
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
        else if (structure.role === 'handler') checkHandler(program, declarations)
        else checkRoleFile(declarations)
      },
    }
  },
}
