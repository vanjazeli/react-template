import { spawn } from 'node:child_process'
import { styleText } from 'node:util'

const steps = process.argv.slice(2)
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const start = performance.now()

if (steps.length === 0) {
  console.error(styleText('red', '✖ No precommit steps given'))
  process.exit(1)
}

function run(step) {
  return new Promise(resolve => {
    let tail = ''
    const child = spawn(npm, ['run', step], {
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
      env: process.stdout.isTTY ? { FORCE_COLOR: '1', ...process.env } : process.env,
    })

    const forward = target => chunk => {
      target.write(chunk)
      tail = (tail + chunk.toString()).slice(-2)
    }
    child.stdout.on('data', forward(process.stdout))
    child.stderr.on('data', forward(process.stderr))

    child.on('close', status => {
      const newlines = tail.endsWith('\n\n') ? 0 : tail.endsWith('\n') ? 1 : 2
      process.stdout.write('\n'.repeat(newlines))
      resolve(status)
    })
  })
}

for (const [index, step] of steps.entries()) {
  const status = await run(step)

  if (status !== 0) {
    console.error(styleText('red', `✖ ${step} failed — stopping (${index} of ${steps.length} steps passed)`))
    process.exit(status ?? 1)
  }

  console.log(styleText('green', `✔ ${step} passed`))
}

const seconds = ((performance.now() - start) / 1000).toFixed(1)
console.log(styleText('green', `\n✔ All ${steps.length} precommit steps passed (${seconds}s)\n`))
