/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        enum lang files tester
 * CVM-Role:        TESTING
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This file tests a component of Zettlr.
 *
 * END HEADER
 */

import { deepStrictEqual } from 'assert'
import path from 'path'
import fs from 'fs'
import enumLangFiles from 'source/common/util/enum-lang-files'

const PO_PATH = path.resolve(__dirname, '../static/lang')

describe('Utility#enumLangFiles()', function () {
  it('enumerates all available language files from /static/lang', function () {
    // First, manually read in the files, because we know that the .po-files we
    // provide are always well-formed.
    const allFiles = fs.readdirSync(PO_PATH)
      .filter(filePath => filePath.toLowerCase().endsWith('.po'))
      .map(filePath => path.basename(filePath, path.extname(filePath)))

    const enumeratedFiles = enumLangFiles([PO_PATH])
      .map(candidate => candidate.tag)
    
      deepStrictEqual(enumeratedFiles, allFiles)
  })
})
