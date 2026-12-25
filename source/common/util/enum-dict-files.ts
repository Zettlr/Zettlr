/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        enumDictFiles
 * CVM-Role:        Utility Function
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This function returns a list of all available dictionaries,
 *                  more specifically, the absolute paths to both the Affix and
 *                  Dic files of said dictionaries. It collects both provided
 *                  dictionaries and user-downloaded ones.
 *
 * END HEADER
 */

import { type Candidate } from './find-lang-candidates'
import path from 'path'
import fs from 'fs'
import { app } from 'electron'
import isDir from './is-dir'
import isFile from './is-file'

export interface DictionaryMetadata {
  /**
   * The foldername of the dictionary. For most cases, this will be a bcp-47
   * language tag, but it may be a variant (such as POSIX de_DE, instead of
   * de-DE). We store it separately here to retrieve languages, where possible.
   * This also allows users to supply dictionaries with odd names if they prefer
   * to have specialized dictionaries (for their work, etc.). These will then
   * show up as literal folder names rather than localized language names.
   */
  tag: string
  // TODO: const tag = Intl.getCanonicalLocales(raw.replace(/_/g, '-'))[0]
  /**
   * The full path to the dictionary folder.
   */
  absPath: string
  /**
   * The affix file name within the dictionary folder.
   */
  aff: string
  /**
   * The dictionary file name within the dictionary folder.
   */
  dic: string
  /**
   * Indicates whether this is a builtin dictionary
   */
  builtin: boolean
}

/**
 * Enumerates all available dictionaries within the specified search paths. By
 * default, this searches in folder `dict` in the Zettlr config directory, and
 * in the bundled dictionaries within its ASAR-file.
 *
 * @param   {string[]}              searchPaths  An array of paths to be searched. Defaults to the built-in paths.
 * @return  {DictionaryMetadata[]}               An array containing metadata for all found dictionaries.
 */
export default function enumDictFiles (searchPaths?: string[]): DictionaryMetadata[] {
  if (searchPaths === undefined) {
    searchPaths = [
      // First: Built-ins
      path.join(__dirname, 'dict'),
      // Then: Additional dictionaries
      path.join(app.getPath('userData'), '/dict'),
    ]
  }

  const availableDictionaries: Array<Candidate & DictionaryMetadata> = []

  for (const directory of searchPaths) {
    for (const subdir of fs.readdirSync(directory)) {
      const dictionaryFolder = path.join(directory, subdir)
      if (!isDir(dictionaryFolder)) {
        continue
      }

      // Additional check to make sure the dictionaries are complete.
      let aff = subdir + '.aff'
      let dic = subdir + '.dic'
      if (!isFile(path.join(dictionaryFolder, aff)) || !isFile(path.join(dictionaryFolder, dic))) {
        // Second try: index-based names
        aff = 'index.aff'
        dic = 'index.dic'
        if (!isFile(path.join(dictionaryFolder, aff)) || !isFile(path.join(dictionaryFolder, dic))) {
          continue // The aff/dic files have weird names -> user has to fix it.
        }
      }

      // Only add the found dictionary if it is not already present. Useful
      // to override the shipped dictionaries.
      availableDictionaries.push({
        tag: subdir,
        absPath: dictionaryFolder,
        aff, dic,
        builtin: dictionaryFolder.startsWith(__dirname)
      })
    }
  }
  return availableDictionaries
}
