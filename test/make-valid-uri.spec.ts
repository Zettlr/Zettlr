/* eslint-disable no-undef */
/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        makeValidUri tester
 * CVM-Role:        TESTING
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This file tests a component of Zettlr.
 *
 * END HEADER
 */

import makeValidUri from '../source/common/util/make-valid-uri'
import assert from 'assert'

const base = '/home/foo/documents'

const makeUriTesters = [
  // Full URIs should be returned as they are
  { input: 'file:///home/foo/documents/test.md', expected: 'safe-file:///home/foo/documents/test.md' },
  { input: 'http://www.example.com/', expected: 'http://www.example.com/' },
  { input: 'ftp://api.somelink.fm/api/test.php', expected: 'ftp://api.somelink.fm/api/test.php' },
  // Update December 12, 2026: We have changed makeValidUri to not add two additional slashes.
  { input: '//shared-host/docs/file.md', expected: 'safe-file://shared-host/docs/file.md' },
  // New test (12.12.2026), to ensure we don't get weird URLs that have a file://, but are on the network
  { input: 'file:////host/share', expected: 'safe-file://host/share' },
  // Relative files with file protocol should be converted to absolute
  { input: 'file://./relative/file.md', expected: 'safe-file:///home/foo/documents/relative/file.md' },
  // Links without protocol should receive the HTTPS protocol
  { input: 'github.com', expected: 'https://github.com/' },
  { input: 'www.zettlr.com', expected: 'https://www.zettlr.com/' },
  // Absolute file paths should be returned with the file protocol
  { input: '/home/bar/documents/absolute.md', expected: 'safe-file:///home/bar/documents/absolute.md' },
  { input: '/Users/user/Documents/test/code-file.json', expected: 'safe-file:///Users/user/Documents/test/code-file.json' },
  // Relative paths both with and without the leading full stop indicator should be converted absolute
  { input: './more/relative.md', expected: 'safe-file:///home/foo/documents/more/relative.md' },
  { input: 'another/relative.md', expected: 'safe-file:///home/foo/documents/another/relative.md' },
  // As this is a .md-file, the heuristic should treat it as a file
  { input: 'folder.bundle/file.md', expected: 'safe-file:///home/foo/documents/folder.bundle/file.md' },
  // This is a moldovan TLD URI. The trailing slash indicates this is not a markdown file.
  { input: 'gov.md/', expected: 'https://gov.md/' },
  // See for the following test: https://github.com/Zettlr/Zettlr/issues/5998
  { input: 'assets/Cover Letter.pdf', expected: 'safe-file:///home/foo/documents/assets/Cover%20Letter.pdf' },
  // Alleviation: Simply make it explicitly relative, either by adding the protocol or with a full stop
  { input: 'file://folder.bundle/file.md', expected: 'safe-file:///home/foo/documents/folder.bundle/file.md' },
  { input: './folder.bundle/file.md', expected: 'safe-file:///home/foo/documents/folder.bundle/file.md' },
  // Finally, our utility should also leave existing, but non-standard protocols alone (see #3853)
  { input: 'test-proto://www.example.com', expected: 'test-proto://www.example.com' },
  // Additional tests for the issues we're having with properly resolving network shares.
  // Windows UNC path with backslashes
  { input: '\\\\NAS\\share\\file.md', expected: 'safe-file://NAS/share/file.md' },
  // file:// prefix plus a UNC path
  { input: 'file:////NAS/share/file.md', expected: 'safe-file://NAS/share/file.md' },
  // Spaces and angle brackets get percent-encoded
  { input: '//shared-host/docs/my file.md', expected: 'safe-file://shared-host/docs/my%20file.md' },
  { input: '//host/<script>.md', expected: 'safe-file://host/%3Cscript%3E.md' },
  // IPv4, IPv6, FQDN hosts
  { input: '//192.168.1.10/share/file.md', expected: 'safe-file://192.168.1.10/share/file.md' },
  { input: '//[2001:db8::1]/share/file.md', expected: 'safe-file://[2001:db8::1]/share/file.md' },
  { input: '//nas.example.com/share/file.md', expected: 'safe-file://nas.example.com/share/file.md' },
  // WebDAV-style @SSL suffix
  { input: '//host@SSL/DavWWWRoot/file.md', expected: 'safe-file://host@SSL/DavWWWRoot/file.md' },
  { input: '/home/bar/file.md', expected: 'safe-file:///home/bar/file.md' },
  { input: 'file://host/share/file.md', expected: 'safe-file:///home/foo/documents/host/share/file.md' },
  // Test cases for #5495. We have removed the condition to simplify URL
  // checking, and these tests ensure we don't accidentally regress on that.
{ input: '\\\\server\\Shared Folder\\img.png', expected: 'safe-file://server/Shared%20Folder/img.png' },
{ input: '//server/Shared Folder/img.png', expected: 'safe-file://server/Shared%20Folder/img.png' },
]

describe('Utility#makeValidUri()', function () {
  for (const test of makeUriTesters) {
    it(`Input "${test.input}" should return "${test.expected}"`, function () {
      assert.strictEqual(makeValidUri(test.input, base), test.expected)
    })
  }
})
