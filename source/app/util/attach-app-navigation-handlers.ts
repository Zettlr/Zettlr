/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        attachAppNavigationHandlers function
 * CVM-Role:        Utility function
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     Listens to navigation events on all webContents across the
 *                  application. Must be called exactly once per app run.
 *
 * END HEADER
 */

import { app, dialog, shell } from 'electron'
import type LogProvider from '../service-providers/log'
import type ConfigProvider from '../service-providers/config'
import { trans } from 'source/common/i18n-main'
import { isRemoteHost, canConnectToRemoteFiles } from './network'
import { fileUrlToPath } from './file-url-to-path'

/**
 * Takes an URL and decides if we should open it externally (web browser,
 * default application, etc.), and does so.
 *
 * @param   {string}  url  The URL to check.
 */
async function maybeOpenExternal (url: string, config: ConfigProvider): Promise<void> {
  // Turn safe-file: into file:
  if (url.toLowerCase().startsWith('safe-file:')) {
    url = url.slice('safe-'.length)
  }

  const parsedUrl = new URL(url)
  const protocol = parsedUrl.protocol.toLowerCase()
  const hostname = parsedUrl.hostname.toLowerCase()
  const { allowedURIProtocols } = config.get().system

  if (protocol === 'file:') {
    // This URL seems to point to a local file. Check the hostname to try to
    // determine whether this file link in actuality points to a remote
    // resource. (We trust local network resources, since if someone has managed
    // to set up malicious stuff within the user's local network, they have
    // bigger issues than a possibly malicious link.)
    // This is only relevant for Windows, since on all other OS, a protocol is
    // required that is caught below.
    if (process.platform === 'win32' && isRemoteHost(hostname) && !await canConnectToRemoteFiles(url, config)) {
      throw new Error('Refused to open remote path.')
    }

    // It's either a local file, or a remote one and the user has allowed it.
    const filePath = fileUrlToPath(parsedUrl.toString())
    if (filePath === undefined) {
      throw new Error('Not a valid local path.')
    }
    const maybeErrorString = await shell.openPath(filePath)
    if (maybeErrorString !== '') {
      throw new Error(maybeErrorString)
    }
  } else if (allowedURIProtocols.includes(protocol)) {
    // Regular link with an allowed protocol
    await shell.openExternal(parsedUrl.toString())
  } else {
    // Unknown protocol -> ask user
    const response = await dialog.showMessageBox({
      title: trans('Open link?'),
      message: trans('This link uses the protocol "%s". Do you want to open this link?', protocol),
      detail: parsedUrl.toString(),
      type: 'question',
      buttons: [
        trans('Cancel'),
        trans('Open link')
      ],
      defaultId: 0,
      cancelId: 0,
      // Allow user to trust the protocol
      checkboxLabel: trans('Always open links using "%s"', protocol),
      checkboxChecked: false
    })

    if (response.response === 0) {
      return // User has cancelled
    }

    // Whitelist protocol 
    if (response.checkboxChecked) {
      config.set('system.allowedURIProtocols', [ ...allowedURIProtocols, protocol ])
    }

    await shell.openExternal(parsedUrl.toString())
  }
}

/**
 * Hooks up an event listener that responds to any new web content being
 * created. Whenever a new webContents is being created, it attaches two event
 * listeners to it that will prevent two things:
 *
 * 1. Prevent navigation away from the window's loaded URL
 * 2. Prevent opening of arbitrary windows with external URLs
 *
 * Instead, the handler will defer opening the passed URL to a helper function
 * that opens that URL in the system's actual web browser, or shows the file in
 * the file browser, if applicable.
 */
export function attachAppNavigationHandlers (log: LogProvider, config: ConfigProvider): void {
  app.on('web-contents-created', (event, webContents) => {
    webContents.setWindowOpenHandler(({ url }) => {
      log.info(`[Navigation Handler] Preventing opening a new window to <${url}>`)
      // NOTE: This is only called when a *renderer* wants to open a new window.
      // We always disallow this since we only create our windows from the main
      // process.
      return { action: 'deny' }
    })

    webContents.on('will-navigate', (event, url) => {
      log.info(`[Navigation Handler] webContents wants to navigate to ${url}`)
      // NOTE: app.isPackaged is false if the executable is called electron
      // (instead of Zettlr)
      if (!app.isPackaged && url.startsWith('http://localhost:3000')) {
        // We are in development, so we must make sure to allow webpack to
        // actually reload the windows. Webpack will always spin up devServers
        // at localhost.
        return true
      }

      // Prevent any navigation from within the window. Instead, transform this
      // into a shell command to open in an actual browser, not within our own
      // browser windows.
      event.preventDefault()
      maybeOpenExternal(url, config).catch(err => {
        const msg = err instanceof Error ? err.message : 'Unknown error'
        log.error(`[Navigation Handler] Could not open URL ${url}: ${msg}`, err)
      })
    })
  })
}
