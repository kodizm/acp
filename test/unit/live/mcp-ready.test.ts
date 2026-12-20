import { describe, expect, test } from 'bun:test'
import { appendFile, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { waitForMcpTools } from '../../../src/live/mcp-ready.ts'

const CONNECTED =
  '2026-12-20T22:13:17.474Z [DEBUG] MCP server "kodizm": Successfully connected (transport: http) in 4025ms\n'
const LISTED =
  '2026-12-20T22:13:17.481Z [DEBUG] MCP server "kodizm": Channel notifications skipped: server did not declare ' +
  'claude/channel capability\n'
const never = () => false

async function logPath(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), 'mcp-ready-')), 'mcp-debug.log')
}

describe('waitForMcpTools', () => {
  test('resolves true once the tools line lands in a log that did not exist yet', async () => {
    const path = await logPath()
    setTimeout(
      () => void writeFile(path, `x [DEBUG] MCP server "kodizm": Starting connection\n${CONNECTED}${LISTED}`),
      150,
    )

    const started = Date.now()
    expect(await waitForMcpTools(path, 5_000, never, 20)).toBe(true)
    expect(Date.now() - started).toBeGreaterThanOrEqual(100)
  })

  test('keeps waiting past the connect line until the tools are listed', async () => {
    const path = await logPath()
    await writeFile(path, CONNECTED)
    setTimeout(() => void appendFile(path, LISTED), 300)

    const started = Date.now()
    expect(await waitForMcpTools(path, 5_000, never, 20)).toBe(true)
    expect(Date.now() - started).toBeGreaterThanOrEqual(250)
  })

  test('keeps waiting through failed attempts until a retry lists the tools', async () => {
    const path = await logPath()
    await writeFile(path, 'x [ERROR] MCP server "kodizm" Connection failed (ECONNREFUSED): ECONNREFUSED\n')
    setTimeout(() => void appendFile(path, CONNECTED + LISTED), 100)

    expect(await waitForMcpTools(path, 5_000, never, 20)).toBe(true)
  })

  test('resolves false at the bound when the tools never arrive', async () => {
    const path = await logPath()
    await writeFile(path, CONNECTED)

    const started = Date.now()
    expect(await waitForMcpTools(path, 200, never, 20)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  test('resolves false as soon as the abort holds, long before the bound', async () => {
    const path = await logPath()
    let stop = false
    setTimeout(() => {
      stop = true
    }, 100)

    const started = Date.now()
    expect(await waitForMcpTools(path, 10_000, () => stop, 20)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  test('rethrows a read error other than a missing log', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mcp-ready-'))

    expect(waitForMcpTools(dir, 200, never, 20)).rejects.toThrow()
  })
})
