/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        collectDirectorySubtree tester
 * CVM-Role:        TESTING
 * Maintainer:      Hartmut Gawehn
 * License:         GNU GPL v3
 *
 * Description:     Tests directory subtree collection, including
 *                  cross-platform paths and cyclic relationships.
 *
 * END HEADER
 */
import assert from 'assert'
import { collectDirectorySubtree } from '../source/win-main/file-manager/util/collect-directory-subtree'

function dir (path: string, parent: string) {
  return { path, dir: parent, type: 'directory' as const }
}

function file (path: string, parent: string) {
  return { path, dir: parent, type: 'file' as const }
}

describe('collectDirectorySubtree', function () {
  it('should include an empty root directory', function () {
    assert.deepStrictEqual(
      collectDirectorySubtree('/root', []),
      new Set(['/root'])
    )
  })

  it('should include direct child directories', function () {
    const descriptors = [
      dir('/root/A', '/root'),
      dir('/root/B', '/root')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/root', descriptors),
      new Set([ '/root', '/root/A', '/root/B' ])
    )
  })

  it('should include deeply nested directories', function () {
    const descriptors = [
      dir('/root/A', '/root'),
      dir('/root/A/B', '/root/A'),
      dir('/root/A/B/C', '/root/A/B')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/root', descriptors),
      new Set([ '/root', '/root/A', '/root/A/B', '/root/A/B/C' ])
    )
  })

  it('should exclude files', function () {
    const descriptors = [
      dir('/root/A', '/root'),
      file('/root/Test.md', '/root'),
      file('/root/A/Test.md', '/root/A')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/root', descriptors),
      new Set([ '/root', '/root/A' ])
    )
  })

  it('should exclude unrelated directory trees', function () {
    const descriptors = [
      dir('/root/A', '/root'),
      dir('/other/B', '/other')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/root', descriptors),
      new Set([ '/root', '/root/A' ])
    )
  })

  it('should distinguish similar directory names', function () {
    const descriptors = [
      dir('/Projekt/A', '/Projekt'),
      dir('/Projekt Backup/B', '/Projekt Backup')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/Projekt', descriptors),
      new Set([ '/Projekt', '/Projekt/A' ])
    )
  })

  it('should support spaces and parentheses', function () {
    const root = '/Sonic Boom'
    const child = '/Sonic Boom/Synthesizer (Analog)'

    assert.deepStrictEqual(
      collectDirectorySubtree(root, [dir(child, root)]),
      new Set([ root, child ])
    )
  })

  it('should support Unicode directory names', function () {
    const root = '/Bücher'
    const child = '/Bücher/音楽'

    assert.deepStrictEqual(
      collectDirectorySubtree(root, [dir(child, root)]),
      new Set([ root, child ])
    )
  })

  it('should support Windows paths', function () {
    const root = 'C:\\Projects'
    const child = 'C:\\Projects\\Sonic Boom'

    assert.deepStrictEqual(
      collectDirectorySubtree(root, [dir(child, root)]),
      new Set([ root, child ])
    )
  })

  it('should support Windows UNC paths', function () {
    const root = '\\\\NAS\\Projects'
    const child = '\\\\NAS\\Projects\\Sonic Boom'

    assert.deepStrictEqual(
      collectDirectorySubtree(root, [dir(child, root)]),
      new Set([ root, child ])
    )
  })

  it('should distinguish literal backslashes in Unix names', function () {
    const descriptors = [
      dir('/root/A', '/root'),
      dir('/root\\Backup', '/')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/root', descriptors),
      new Set([ '/root', '/root/A' ])
    )
  })

  it('should handle cyclic parent relationships', function () {
    const descriptors = [
      dir('/A', '/B'),
      dir('/B', '/A')
    ]

    assert.deepStrictEqual(
      collectDirectorySubtree('/A', descriptors),
      new Set([ '/A', '/B' ])
    )
  })
})
