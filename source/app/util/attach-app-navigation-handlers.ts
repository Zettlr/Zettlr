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
import { isIP, BlockList } from 'net'
import { fileURLToPath } from 'url'

// We use the block list functionality to check whether some IP address can be
// considered local.
const localNetworks = new BlockList()
// Loopback interfaces
localNetworks.addSubnet('127.0.0.0', 8)
localNetworks.addAddress('::1', 'ipv6')
// RFC 1918 (updated by RFC 6761) private subnets (which are never assigned to
// non-local addresses)
localNetworks.addSubnet('10.0.0.0', 8)
localNetworks.addSubnet('172.16.0.0', 12)
localNetworks.addSubnet('192.168.0.0', 16)
// The following subnet is used by computers if they cannot receive an IP lease.
localNetworks.addSubnet('169.254.0.0', 16)
// Various local subnets
localNetworks.addSubnet('100.64.0.0', 10) // CGNAT, used by Tailscale
localNetworks.addSubnet('fc00::', 7, 'ipv6') // Unique local (incl. Tailscale)
localNetworks.addSubnet('fe80::', 10, 'ipv6') // Link-local

/**
 * Checks the provided hostname (taken from url.hostname) and tries to determine
 * whether it points to outside the local network.
 *
 * @param   {string}   hostname  The hostname part of a URL
 *
 * @return  {boolean}            Whether it seems to point to a local resource.
 */
function isRemoteHost (hostname: string): boolean {
  const ipFamily = isIP(hostname)

  if (ipFamily === 4) {
    return !localNetworks.check(hostname, 'ipv4')
  } else if (ipFamily === 6) {
    return !localNetworks.check(hostname, 'ipv6')
  } else {
    // NOTE on this: According to the DNS specification in RFC 1034, anything
    // that does NOT include a dot will be "auto-completed" to a domain that
    // must point to the local network. (cf.: https://www.rfc-editor.org/info/rfc1034/)
    return hostname.includes('.')
  }
}

/**
 * Checks whether the user has given permission to connect to remote files. If
 * permission was given (the function prompts the user if applicable), returns
 * true. This function only makes sense on Windows, since on UNIX platforms,
 * remote resources must be mounted prior to accessing them, or they need to
 * specify an smb:-protocol which is handled at another place.
 * 
 * @platform win32
 *
 * @param   {string}            url     The URL to prompt for
 * @param   {ConfigProvider}    config  The config provider
 *
 * @return  {Promise<boolean>}          Returns whether permission is granted
 */
async function canConnectToRemoteFiles (url: string, config: ConfigProvider): Promise<boolean> {
  const { alwaysConnectToRemoteFiles } = config.get().system

  if (alwaysConnectToRemoteFiles) {
    return true // Permission was given, do not prompt
  }

  const response =  await dialog.showMessageBox({
    title: trans('Open link to remote file?'),
    message: trans('This link points to a remote file location. Do you want to open this remote file?'),
    type: 'question',
    detail: url,
    buttons: [
      trans('Cancel'),
      trans('Open file')
    ],
    defaultId: 0,
    cancelId: 0,
    checkboxLabel: trans('Always open links to remote files'),
    checkboxChecked: false
  })

  if (response.response === 0) {
    return false
  }

  // Remember the choice
  if (response.checkboxChecked) {
    config.set('system.alwaysConnectToRemoteFiles', true)
  }

  return true
}

/**
 * Takes an URL and decides if we should open it externally (web browser,
 * default application, etc.), and does so.
 *
 * @param   {string}  url  The URL to check.
 */
async function maybeOpenExternal (url: string, config: ConfigProvider): Promise<void> {
  const parsedUrl = new URL(url)
  const protocol = parsedUrl.protocol.toLowerCase()
  const hostname = parsedUrl.hostname.toLowerCase()
  const { allowedURIProtocols } = config.get().system

  if ([ 'file:', 'safe-file:' ].includes(protocol)) {
    // This URL seems to point to a local file. Check the hostname to try to
    // determine whether this file link in actuality points to a remote
    // resource. (We trust local network resources, since if someone has managed
    // to set up malicious stuff within the user's local network, they have
    // bigger issues than a possibly malicious link.)
    if (isRemoteHost(hostname) && !await canConnectToRemoteFiles(url, config)) {
      // The file seems to point to a remote resource, and the user has not
      // given permission to open the file.
      return
    }

    // It's either a local file, or a remote one and the user has allowed it.

    // It looks like a file on the local network -> pass to openPath.
    if (protocol === 'safe-file:') {
      parsedUrl.protocol = 'file:'
    }
    const filePath = fileURLToPath(parsedUrl.toString())
    const maybeErrorString = await shell.openPath(filePath)
    if (maybeErrorString !== '') {
      throw new Error(maybeErrorString)
    }
  } else if (allowedURIProtocols.includes(protocol)) {
    // Regular link with an allowed protocol
    await shell.openExternal(url)
  } else {
    // Unknown protocol -> ask user
    const response = await dialog.showMessageBox({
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

    if (response.response === 0) {
      return // User has cancelled
    }

    // Whitelist protocol 
    if (response.checkboxChecked) {
      config.set('system.allowedURIProtocols', [ ...allowedURIProtocols, protocol ])
    }

    await shell.openExternal(url)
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
