/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        Dictionary file lookup tests
 * CVM-Role:        TESTING
 * License:         GNU GPL v3
 *
 * Description:     Exercise spellchecker selection with on-disk dictionary names.
 *
 * END HEADER
 */

import { deepStrictEqual, strictEqual } from 'assert'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { findDictionaryFile } from 'source/common/util/enum-dict-files'

describe('Utility#findDictionaryFile()', function () {
  let root: string

  beforeEach(function () {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'zettlr-dict-'))
  })

  afterEach(function () {
    fs.rmSync(root, { recursive: true, force: true })
  })

  function install (name: string, basename = name): { aff: string, dic: string } {
    const folder = path.join(root, name)
    fs.mkdirSync(folder)
    const aff = path.join(folder, basename + '.aff')
    const dic = path.join(folder, basename + '.dic')
    fs.writeFileSync(aff, 'SET UTF-8\n')
    fs.writeFileSync(dic, '1\nbanana\n')
    return { aff, dic }
  }

  it('keeps two installed dictionaries with similar locale names distinct', function () {
    const underscored = install('pt_BR')
    const hyphenated = install('pt-BR')

    deepStrictEqual(findDictionaryFile('pt_BR', [root]), { tag: 'pt_BR', ...underscored })
    deepStrictEqual(findDictionaryFile('pt-BR', [root]), { tag: 'pt-BR', ...hyphenated })
  })

  it('selects an arbitrary dictionary name and ignores a missing selection', function () {
    const custom = install('Medical terminology', 'index')

    deepStrictEqual(findDictionaryFile('Medical terminology', [root]), { tag: 'Medical terminology', ...custom })
    strictEqual(findDictionaryFile('Not installed', [root]), undefined)
  })
})
