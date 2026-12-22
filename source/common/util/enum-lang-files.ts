/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        enumLangFiles
 * CVM-Role:        Utility Function
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This utility function returns a list of all available
 *                  translations, both provided by the app and available in the
 *                  "lang" directory in the user data. Translations in the
 *                  userData have higher priority since these also contain updates.
 *
 * END HEADER
 */

import { type Candidate } from './find-lang-candidates'
import path from 'path'
import * as bcp47 from 'bcp-47'
import fs from 'fs'
import isFile from './is-file'
import { app } from 'electron'

export interface LangFileMetadata {
  path: string
}

/**
 * Enumerates all language files available to load, based on the given search paths.
 * @param   {string[]}  searchPaths  An array of paths to search for. Defaults to the standard locations of translation files
 *
 * @return  {Array}                  An array containing metadata for all found files.
 */
export default function enumLangFiles (searchPaths?: string[]): Array<Candidate & LangFileMetadata> {
  if (searchPaths === undefined) {
    searchPaths = [
      // Custom user-defined translations, if available. Must be first to
      // override built-in languages.
      path.join(app.getPath('userData'), '/lang'),
      // Built-in languages.
      path.join(__dirname, '/lang')
    ]
  }
  // Now go through all search paths and enumerate all available files of interest
  const candidates = []
  for (const searchPath of searchPaths) {
    for (const file of fs.readdirSync(searchPath)) {
      const absPath = path.join(searchPath, file)
      // Sanity checks
      if (!isFile(absPath) || path.extname(file.toLowerCase()) !== '.po') {
        continue
      }

      const schema = bcp47.parse(file.substring(0, file.lastIndexOf('.')))
      if (schema === undefined || schema.type !== 'language') {
        continue
      }

      try {
        // Sanitize the language tag
        const tag = bcp47.stringify(schema)
        candidates.push({ tag, path: absPath })
      } catch (err: unknown) {
        // stringify can throw an error if something is off with the schema.
      }
    }
  }
  return candidates
}
