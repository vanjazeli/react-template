import ts from 'typescript'

export const ALL_EXPORTS = '*'

const SCRIPT_KINDS = { '.ts': ts.ScriptKind.TS, '.tsx': ts.ScriptKind.TSX, '.js': ts.ScriptKind.JS, '.jsx': ts.ScriptKind.JSX }

const hasModifier = (node, kind) => ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(modifier => modifier.kind === kind)

const collectBindingNames = (name, out) => {
  if (ts.isIdentifier(name)) {
    out.push(name)
    return
  }
  for (const element of name.elements) {
    if (!ts.isOmittedExpression(element)) collectBindingNames(element.name, out)
  }
}

const importTypeName = qualifier => {
  if (!qualifier) return ALL_EXPORTS
  let left = qualifier
  while (ts.isQualifiedName(left)) left = left.left
  return [left.text]
}

export const extractModuleInfo = (fileName, text) => {
  const extension = fileName.slice(fileName.lastIndexOf('.'))
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, false, SCRIPT_KINDS[extension] ?? ts.ScriptKind.TS)
  const imports = []
  const exports = []
  const range = node => ({ start: node.getStart(sourceFile), end: node.getEnd() })
  const addImport = (specifier, names, kind, node) => imports.push({ specifier, names, kind, ...range(node) })
  const addExport = (name, node) => exports.push({ name, ...range(node) })

  for (const statement of sourceFile.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause
      let names = ALL_EXPORTS
      if (clause) {
        names = clause.name ? ['default'] : []
        const bindings = clause.namedBindings
        if (bindings && ts.isNamespaceImport(bindings)) names = ALL_EXPORTS
        else if (bindings) names.push(...bindings.elements.map(element => (element.propertyName ?? element.name).text))
      }
      addImport(statement.moduleSpecifier.text, names, 'import', statement)
      continue
    }

    if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause
      if (statement.moduleSpecifier) {
        let names = ALL_EXPORTS
        if (clause && ts.isNamespaceExport(clause)) addExport(clause.name.text, clause.name)
        if (clause && ts.isNamedExports(clause)) {
          names = clause.elements.map(element => (element.propertyName ?? element.name).text)
          for (const element of clause.elements) addExport(element.name.text, element.name)
        }
        addImport(statement.moduleSpecifier.text, names, 'reexport', statement)
      } else if (clause && ts.isNamedExports(clause)) {
        for (const element of clause.elements) addExport(element.name.text, element.name)
      }
      continue
    }

    if (ts.isExportAssignment(statement)) {
      if (!statement.isExportEquals) addExport('default', statement)
      continue
    }

    if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword)) continue

    if (ts.isVariableStatement(statement)) {
      const identifiers = []
      for (const declaration of statement.declarationList.declarations) collectBindingNames(declaration.name, identifiers)
      for (const identifier of identifiers) addExport(identifier.text, identifier)
    } else if (hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) {
      addExport('default', statement.name ?? statement)
    } else if (statement.name && ts.isIdentifier(statement.name)) {
      addExport(statement.name.text, statement.name)
    }
  }

  if (/\bimport\s*\(/.test(text)) {
    const visit = node => {
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const [argument] = node.arguments
        if (argument && ts.isStringLiteralLike(argument)) addImport(argument.text, ALL_EXPORTS, 'dynamic', node)
      } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
        addImport(node.argument.literal.text, importTypeName(node.qualifier), 'importType', node)
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
  }

  return { imports, exports }
}
