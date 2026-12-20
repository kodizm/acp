import { readFile } from 'node:fs/promises'

/** The line the CLI's `--debug=mcp` log gets once a server answered `initialize` and listed its tools. */
const CONNECTED = /MCP server "[^"]+": Successfully connected/

/**
 * Wait until the CLI's MCP debug log at `path` reports a connected server, or `timeoutMs` passes.
 *
 * An interactive CLI sends its first request while its MCP servers still connect, so that request carries none of
 * their tools; `alwaysLoad` and the MCP wait variables hold back only a `-p` run. A failed attempt is retried by the
 * CLI and logged without a final line, so only a connect ends the wait early. A pane runs under
 * `--strict-mcp-config` with one server, so any server's connect counts.
 *
 * @returns false when the bound passed first; a log that never appeared reads as not connected.
 */
export async function waitForMcpConnected(path: string, timeoutMs: number, pollMs = 100): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const log = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        return ''
      }
      throw error
    })
    if (CONNECTED.test(log)) {
      return true
    }
    const left = deadline - Date.now()
    if (left <= 0) {
      return false
    }
    await Bun.sleep(Math.min(pollMs, left))
  }
}
