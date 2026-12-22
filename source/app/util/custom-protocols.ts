/**
 * @ignore
 * BEGIN HEADER
 *
 * CVM-Role:        Utility function
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     Registers custom protocols for the application.
 *
 * END HEADER
 */

import type LogProvider from '@providers/log'
import { protocol } from 'electron'
import { promises as fs, constants as FSConstants } from 'fs'
import path from 'path'
import type ConfigProvider from '../service-providers/config'
import { isRemoteHost } from './network'
import { fileUrlToPath } from './file-url-to-path'

// Reference if we need more: https://www.iana.org/assignments/media-types/media-types.xhtml
const CONTENT_TYPE_MAP = new Map([
  [ '.svg', 'image/svg+xml' ],
  [ '.jpg', 'image/jpeg' ],
  [ '.jpeg', 'image/jpeg' ],
  [ '.gif', 'image/gif' ],
  [ '.tiff', 'image/tiff' ],
  [ '.tif', 'image/tiff' ],
  [ '.ico', 'image/vnd.microsoft.icon' ],
  [ '.png', 'image/png' ],
  [ '.webp', 'image/webp' ],
  [ '.mp4', 'video/mp4' ],
  [ '.webm', 'video/webm' ],
  [ '.pdf', 'application/pdf' ]
])

/**
 * Returns file-type-specific content type headers, suitable for use in Response
 *
 * @param   {string}                  filePath  The file's path
 *
 * @return  {Record<string, string>}            A record of headers
 */
function headersForFileType (filePath: string): Record<string, string> {
  const headers: Record<string, string> = {}
  const type = CONTENT_TYPE_MAP.get(path.extname(filePath))
  if (type !== undefined) {
    headers['Content-type'] = type
  }
  return headers
}

export default function registerCustomProtocols (logger: LogProvider, config: ConfigProvider): void {
  // Make it possible to safely load external files.
  // To do so, we use a custom safe-file: protocol that essentially looks like
  // file:, but allows us to handle it separately.
  // See https://stackoverflow.com/a/61623585/873661
  const protocolName = 'safe-file'

  logger.info(`Registering custom protocol ${protocolName}`)
  protocol.handle(protocolName, async request => {
    try {
      // Turn safe-file: into file:
      const url = new URL(request.url.slice('safe-'.length))
      const hostname = url.hostname.toLowerCase()
      const { alwaysConnectToRemoteFiles } = config.get().system

      // Check whether the file points to a remote host and whether we can load it.
      if (process.platform === 'win32' && isRemoteHost(hostname) && !alwaysConnectToRemoteFiles) {
        logger.error(`[Protocol Handler] Refused to load remote resource ${url.toString()}: To load remote files using safe-file, turn on "Always connect to remote files" in the preferences.`)
        return new Response(null, { status: 403, statusText: `Refused to load remote resource ${url.toString()}` })
      }

      const pathName = fileUrlToPath(url.toString())
      if (pathName === undefined) {
        logger.error(`[Protocol Handler] Cannot load ${url.toString()}.`)
        return new Response(null, { status: 404, statusText: 'File not found' })
      }

      // File must be visible to the process and readable
      await fs.access(pathName, FSConstants.F_OK | FSConstants.R_OK)

      // NOTE: This shenanigan appears to now be due to a change in TS 5.7, see
      // https://stackoverflow.com/q/79345535
      const fileBuffer = await fs.readFile(pathName)
      const array: ArrayBuffer = (new Uint8Array(fileBuffer)).buffer
      const blob = new Blob([array])
      return new Response(blob, {
        status: 200,
        // Prevent that local files are cached
        headers: {
          'Cache-control': 'no-store',
          pragma: 'no-cache',
          // Headers are important, since otherwise, e.g., SVG images or PDFs
          // aren't properly rendered (see #5496)
          ...headersForFileType(pathName)
        }
      })
    } catch (err: unknown) {
      const msg = `Error loading external file: ${err instanceof Error ? err.message : 'Unknown error'}`
      logger.error(msg, err)
      return new Response(msg, { status: 500 })
    }
  })
}
