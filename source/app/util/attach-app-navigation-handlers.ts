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

/**
 * Takes an URL and decides if we should open it externally (web browser,
 * default application, etc.), and does so.
 *
 * @param   {string}  url  The URL to check.
 */
async function maybeOpenExternal (url: string, config: ConfigProvider): Promise<void> {
  const parsed = new URL(url)
  const protocol = parsed.protocol.toLowerCase()
  const { allowedURIProtocols } = config.get().system

  if (url.startsWith('safe-file://')) {
    // will-navigate assumes an URL and will pass an encoded URI, so we have to
    // make sure to decode the url so that %28 becomes ( again.
    const unencoded = decodeURIComponent(url).substring(12)
    // On Windows, it likes to add a third slash at the beginning (because
    // unlike UNIX, absolute paths start with a letter, not a slash)
    const leadingSlash = unencoded.startsWith('/') && process.platform === 'win32'
    const realPath = leadingSlash ? unencoded.substring(1) : unencoded
    // We need to remove the protocol to ensure shell.openPath works.
    void shell.openPath(realPath).then(maybeErrorString => {
      if (maybeErrorString !== '') {
        console.error(`[Window Manager] Could not open path ${realPath}: ${maybeErrorString}.`)
      }
    })
  } else if (allowedURIProtocols.includes(protocol)) {
    // Regular link with an allowed protocol
    shell.openExternal(url).catch(err => {
      console.error(`[Window Manager] Could not open URL ${url}: ${err.message}.`)
    })
  } else {
    // Unknown protocol -> ask user
    dialog.showMessageBox({
      title: trans('Open link?'),
      message: trans('This link uses the protocol "%s". Do you want to open this link?', protocol),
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
      .then(response => {
        if (response.response === 0) {
          return // User has cancelled
        }

        // Whitelist protocol 
        if (response.checkboxChecked) {
          config.set('system.allowedURIProtocols', [ ...allowedURIProtocols, protocol ])
        }

        shell.openExternal(url).catch(err => {
          console.error(`[Window Manager] Could not open URL ${url}: ${err.message}.`)
        })
      })
      .catch(err => console.error(err))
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
