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
import { fileURLToPath } from 'url'
import type ConfigProvider from '../service-providers/config'
import { canConnectToRemoteFiles, isRemoteHost } from './network'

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
  // Make it possible to safely load external files
  // In order to load files, the 'safe-file' protocol has to be used instead of 'file'
  // https://stackoverflow.com/a/61623585/873661
  const protocolName = 'safe-file'

  logger.info(`Registering custom protocol ${protocolName}`)
  protocol.handle(protocolName, async request => {
    try {
      // Turn safe-file: into file:
      const url = new URL(request.url.slice('safe-'.length))

      // Check whether the file points to a remote host and whether we can load it.
      if (isRemoteHost(url.hostname) && !await canConnectToRemoteFiles(request.url, config)) {
        logger.error(`[Protocol Handler] Refused to load remote resource ${request.url}: User refused to connect`)
        return new Response(null, { status: 403, statusText: `Refused to load remote resource ${request.url}` })
      }

      let pathName = ''
      if (process.platform === 'win32') {
        // Pass the normalized URL, since fileURLToPath expects file: protocols.
        // This works both for remote and local hosts
        pathName = fileURLToPath(url.toString())
      } else if (url.hostname !== '' && process.platform === 'darwin') {
        // macOS -> here, fileURLToPath will throw an error if the host
        // is not empty or localhost. We assume that network paths on macOS are
        // mounted under /Volumes with the hostname.
        pathName = `/Volumes/${url.hostname}${decodeURIComponent(url.pathname)}`
      } else if (url.hostname === '') {
        pathName = fileURLToPath(url.toString())
      } else {
        // UNIX system and hostname is not empty -> cannot resolve the URL
        logger.error(`[Protocol Handler] Refused to load remote resource ${request.url}: Cannot load remote files on UNIX using safe-file:. Try smb: instead.`)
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
