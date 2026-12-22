/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        Network utility functions
 * CVM-Role:        Utility
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     Some functions to check and/or prompt for network access.
 *
 * END HEADER
 */
import { isIP, BlockList } from 'net'
import type ConfigProvider from '../service-providers/config'
import { dialog } from 'electron'
import { trans } from 'source/common/i18n-main'

// We use the block list functionality to check whether some IP address can be
// considered local.
const localNetworks = new BlockList()
// The following have been taken from https://nodejs.org/api/net.html#blocklistprivate_ranges
// TODO: This has been added in Node 26.8, so we can uncomment the following
// line as soon as Electron switches to Node 26.8:
// localNetworks.addCIDRs(BlockList.PRIVATE_RANGES)

// Loopback interfaces
localNetworks.addSubnet('127.0.0.0', 8)
localNetworks.addAddress('::1', 'ipv6')
// RFC 1918 (updated by RFC 6761) private subnets (which are never assigned to
// non-local addresses)
localNetworks.addSubnet('10.0.0.0', 8)
localNetworks.addSubnet('172.16.0.0', 12)
localNetworks.addSubnet('192.168.0.0', 16)
// Link-Locals
localNetworks.addSubnet('169.254.0.0', 16) // IPv4 link-local
localNetworks.addSubnet('fe80::', 10, 'ipv6') // IPv& link-local
localNetworks.addSubnet('fc00::', 7, 'ipv6') // Unique local (ULA)

/**
 * Checks the provided hostname (taken from url.hostname) and tries to determine
 * whether it points to outside the local network.
 *
 * @param   {string}   hostname  The hostname part of a URL
 *
 * @return  {boolean}            Whether it seems to point to a local resource.
 */
export function isRemoteHost (hostname: string): boolean {
  // The URL parser treats IPv6 IPs by surrounding it with brackets.
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    hostname = hostname.slice(1, hostname.length - 1)
  }

  const ipFamily = isIP(hostname)

  if (ipFamily === 4) {
    return !localNetworks.check(hostname, 'ipv4')
  } else if (ipFamily === 6) {
    return !localNetworks.check(hostname, 'ipv6')
  } else {
    // NOTE on this: According to the DNS specification in RFC 1034, anything
    // that does NOT include a dot should be "auto-completed" to a domain that
    // must point to the local network. (cf.: https://www.rfc-editor.org/info/rfc1034/)
    // Important, if there's some odd DNS setting, of course there is the
    // possibility that even `local-nas` may resolve to `local-nas.evil.org`,
    // but that's not something we can check or guard against.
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
export async function canConnectToRemoteFiles (url: string, config: ConfigProvider): Promise<boolean> {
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
