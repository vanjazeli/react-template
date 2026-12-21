import { relative } from 'node:path'

export default async function* failuresReporter(source) {
  for await (const event of source) {
    if (event.type !== 'test:fail' || event.data.details.type === 'suite') continue
    const { name, file, line, details } = event.data
    const error = details.error.cause ?? details.error
    yield `✖ ${name} (${relative(process.cwd(), file)}:${line})\n${error.message}\n\n`
  }
}
