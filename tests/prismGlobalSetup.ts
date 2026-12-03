import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import type { TestProject } from 'vitest/node'

/** 別のテスト実行と衝突しないよう、未指定なら空きポートを選ぶ。 */
async function choosePort(): Promise<number> {
  if (process.env.PRISM_TEST_PORT) return Number(process.env.PRISM_TEST_PORT)
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}

declare module 'vitest' {
  export interface ProvidedContext {
    prismBaseUrl: string
  }
}

/** テスト全体で Prism を1回起動し、終了時に停止する。 */
export default async function setup(project: TestProject) {
  const port = await choosePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const prism: ChildProcess = spawn(
    process.execPath,
    ['node_modules/@stoplight/prism-cli/dist/index.js', 'mock', 'open.yaml', '--host', '127.0.0.1', '--port', String(port)],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let output = ''
  prism.stdout?.on('data', (chunk) => (output += String(chunk)))
  prism.stderr?.on('data', (chunk) => (output += String(chunk)))

  const deadline = Date.now() + 30_000
  for (;;) {
    if (prism.exitCode !== null) throw new Error(`Prism exited early:\n${output}`)
    try {
      const res = await fetch(`${baseUrl}/api/inventory?productCode=READY`)
      if (res.ok && prism.exitCode === null) break
    } catch {
      // 起動待ち
    }
    if (Date.now() > deadline) {
      prism.kill()
      throw new Error(`Prism did not start within 30s:\n${output}`)
    }
    await delay(200)
  }

  project.provide('prismBaseUrl', baseUrl)

  return async () => {
    prism.kill('SIGTERM')
    await new Promise<void>((resolve) => {
      if (prism.exitCode !== null) return resolve()
      prism.once('exit', () => resolve())
      setTimeout(resolve, 5_000)
    })
  }
}
