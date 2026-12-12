/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        fetchLinkPreview command
 * CVM-Role:        <none>
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This command fetches a small preview for a link
 *
 * END HEADER
 */

import { fetchLinkPreview, type LinkPreviewResult } from '@common/util/fetch-link-preview'
import ZettlrCommand from './zettlr-command'
import path from 'path'
import extractYamlFrontmatter from '@common/util/extract-yaml-frontmatter'
import { nativeImage } from 'electron'
import type { AppServiceContainer } from 'source/app/app-service-container'
import { fileUrlToPath } from 'source/app/util/file-url-to-path'
import { isRemoteHost } from 'source/app/util/network'
import { pathToFileURL } from 'url'

const MAX_FILE_PREVIEW_LENGTH = 300

export default class FetchLinkPreview extends ZettlrCommand {
  constructor (app: AppServiceContainer) {
    super(app, 'fetch-link-preview')
  }

  /**
   * Fetches a link preview for a given URL. Returns undefined if any error occurs.
   *
   * @param   {string}                                evt  The event
   * @param   {string}                                arg  The URL
   *
   * @return  {Promise<LinkPreviewResult|undefined>}       The result
   */
  async run (evt: string, arg: string): Promise<LinkPreviewResult|undefined> {
    const { showLinkPreviews } = this._app.config.getConfig().editor
    const { alwaysConnectToRemoteFiles } = this._app.config.getConfig().system

    if (!showLinkPreviews) {
      return undefined // No link previews wanted
    }

    // Catch a set of links that we can't fetch a preview for
    if (arg.startsWith('mailto:')) {
      return undefined
    }

    // If the link is a file or safe-file link, try to turn the URL into a path.
    if (arg.startsWith('safe-file://') || arg.startsWith('file://')) {
      const filePath = fileUrlToPath(arg)
      if (filePath === undefined) {
        return undefined
      }

      arg = filePath
    }
    
    if (path.isAbsolute(arg)) {
      try {
        const { hostname } = pathToFileURL(arg)
        // Ensure we don't connect to a remote resource on Windows just because
        // it looks like a local file path and the user does not want that.
        if (process.platform === 'win32' && isRemoteHost(hostname) && !alwaysConnectToRemoteFiles) {
          return undefined
        }

        const descriptor = await this._app.fsal.getDescriptorForAnySupportedFile(arg)
        const returnValue: LinkPreviewResult = {
          title: descriptor.name,
          summary: undefined,
          image: undefined
        }

        if (descriptor.type === 'code') {
          // For code files, preview the first ten lines
          const contents = await this._app.fsal.loadAnySupportedFile(arg)
          const lines = contents.split('\n')
          returnValue.summary = lines.slice(0, 10).join('\n')
        } else if (descriptor.type === 'file') {
          // For Markdown files, use either an existing abstract from the
          // frontmatter, or until we have either ten lines, or at most 200
          // characters.
          const rawContents = await this._app.fsal.loadAnySupportedFile(arg)
          const { frontmatter, content } = extractYamlFrontmatter(rawContents)

          if (frontmatter !== null && 'abstract' in frontmatter) {
            returnValue.summary = frontmatter.abstract
          } else {
            const lines = content.split('\n')
            returnValue.summary = ''
            let i = 0
            while (returnValue.summary.length <= MAX_FILE_PREVIEW_LENGTH && i < 10) {
              const remainingChars = MAX_FILE_PREVIEW_LENGTH - returnValue.summary.length
              if (lines[i].length <= remainingChars) {
                returnValue.summary += lines[i] + '\n'
              } else {
                returnValue.summary += lines[i].slice(0, remainingChars) + '…'
              }
              i++
            }
          }
        } else if (/\.(png|jpe?g)$/.test(descriptor.name)) {
          // Image file
          const img = nativeImage.createFromPath(descriptor.path)
          if (!img.isEmpty()) {
            const { width, height } = img.getSize()
            returnValue.summary = `${width}x${height}px`

            // Now resize so it's easier to load
            const small = height > width
              ? img.resize({ height: 100 })
              : img.resize({ width: 100 })

            returnValue.image = small.toDataURL()
          }
        } // Else: Unsupported file, leave it at the title

        return returnValue
      } catch (err: unknown) {
        return undefined
      }
    } // END: Local files (absolute paths)

    try {
      return await fetchLinkPreview(arg)
    } catch (err: unknown) {
      if (err instanceof Error) {
        this._app.log.verbose(`[Application] Could not fetch link preview for URL ${arg}: ${err.message}`)
      }
      return undefined // Silently swallow errors
    }
  }
}
