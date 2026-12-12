/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        FileUrlToPath
 * CVM-Role:        Utility Function
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     A wrapper around `url.fileURLToPath` that makes it platform
 *                  aware. Instead of calling the function and having to catch
 *                  potential errors, this implementation tries to make a few
 *                  guesses such that users can work on Windows and macOS using
 *                  remote file paths without having to change their links all
 *                  the time.
 *
 * END HEADER
 */

import { fileURLToPath } from 'url'

/**
 * Wrapper around `url.fileURLToPath` that tests a set of additional conditions
 * and assumptions about where remote network hosts may be on various OS. If a
 * URL cannot be safely turned into a filePath, taking into account the
 * platform, it returns undefined.
 *
 * @param   {string}  url  The URL to turn into a file path
 *
 * @return  {string}       The file path, or undefined.
 */
export function fileUrlToPath (url: string): string|undefined {
  try {
    if (url.toLowerCase().startsWith('safe-file:')) {
      url = url.slice('safe-'.length)
    }

    const parsedURL = new URL(url)

    if (process.platform === 'win32') {
      // On Windows, fileURLToPath allows for custom hostnames, so we can just
      // use this function as-is.
      return fileURLToPath(parsedURL.toString())
    } else if (parsedURL.hostname !== '' && process.platform === 'darwin') {
      // On UNIX systems, fileURLToPath throws an error if the hostname is not
      // empty or "localhost," but on macOS we can make a reasonable assumption
      // that //host/file.md is mapped to /Volumes/host/file.md.
      return `/Volumes/${parsedURL.hostname}${decodeURIComponent(parsedURL.pathname)}`
    } else if (parsedURL.hostname === '' || parsedURL.hostname === 'localhost') {
      // On every OS, fileURLToPath works fine if the hostname is empty or
      // localhost.
      return fileURLToPath(parsedURL.toString())
    } else {
      // UNIX system and hostname is not empty -> cannot resolve the URL
      return undefined
    }
  } catch (err) {
    return undefined
  }
}
