import { describe, expect, test } from 'bun:test'
import { appendFile, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { waitForMcpConnected } from '../../../src/live/mcp-ready.ts'

const CONNECTED =
  '2026-12-20T22:13:17.474Z [DEBUG] MCP server "kodizm": Successfully connected (transport: http) in 4025ms\n'
const never = () => false

async function logPath(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), 'mcp-ready-')), 'mcp-debug.log')
}

describe('waitForMcpConnected', () => {
  test('resolves true once the connect line lands in a log that did not exist yet', async () => {
    const path = await logPath()
    setTimeout(() => void writeFile(path, `x [DEBUG] MCP server "kodizm": Starting connection\n${CONNECTED}`), 150)

    const started = Date.now()
    expect(await waitForMcpConnected(path, 5_000, never, 20)).toBe(true)
    expect(Date.now() - started).toBeGreaterThanOrEqual(100)
  })

  test('keeps waiting through failed attempts until a retry connects', async () => {
    const path = await logPath()
    await writeFile(path, 'x [ERROR] MCP server "kodizm" Connection failed (ECONNREFUSED): ECONNREFUSED\n')
    setTimeout(() => void appendFile(path, CONNECTED), 100)

    expect(await waitForMcpConnected(path, 5_000, never, 20)).toBe(true)
  })

  test('resolves false at the bound when the server never connects', async () => {
    const path = await logPath()
    await writeFile(path, 'x [DEBUG] MCP server "kodizm": Starting connection with timeout of 30000ms\n')

    const started = Date.now()
    expect(await waitForMcpConnected(path, 200, never, 20)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  test('resolves false as soon as the abort holds, long before the bound', async () => {
    const path = await logPath()
    let stop = false
    setTimeout(() => {
      stop = true
    }, 100)

    const started = Date.now()
    expect(await waitForMcpConnected(path, 10_000, () => stop, 20)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  test('rethrows a read error other than a missing log', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mcp-ready-'))

    expect(waitForMcpConnected(dir, 200, never, 20)).rejects.toThrow()
  })
})
