import { readFile } from 'node:fs/promises'

/**
 * The line the CLI's `--debug=mcp` log gets once a server's tools are in the session. `Successfully connected`
 * comes earlier, after `initialize` and before `tools/list` answers, so a prompt sent on it can still go out without
 * the server's tools. The channel line follows the listing on 2.1.326 and 2.1.352, whether the server declares
 * channels or not.
 */
const LISTED = /MCP server "[^"]+": Channel notifications/

/**
 * Wait until the CLI's MCP debug log at `path` reports a server's tools listed, `timeoutMs` passes, or `aborted`
 * holds.
 *
 * An interactive CLI sends its first request while its MCP servers still connect, so that request carries none of
 * their tools; `alwaysLoad` and the MCP wait variables hold back only a `-p` run. A failed attempt is retried by the
 * CLI and logged without a final line, so only a listing ends the wait early. A pane runs under
 * `--strict-mcp-config` with one server, so any server's listing counts.
 *
 * @returns true once listed; false at the bound or on an abort. A log that never appeared reads as not listed.
 * @throws {NodeJS.ErrnoException} for a read error other than a missing log.
 */
export async function waitForMcpTools(
  path: string,
  timeoutMs: number,
  aborted: () => boolean,
  pollMs = 100,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (!aborted()) {
    const log = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        return ''
      }
      throw error
    })
    if (LISTED.test(log)) {
      return true
    }
    const left = deadline - Date.now()
    if (left <= 0) {
      return false
    }
    await Bun.sleep(Math.min(pollMs, left))
  }

  return false
}
