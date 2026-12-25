/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        DictionaryProvider class
 * CVM-Role:        Service Provider
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This file loads the dictionaries on instantiation and
 *                  provides functions to check misspelled words.
 *
 * END HEADER
 */

import EventEmitter from 'events'
// NOTE: We have to include the compiled Nodehun.node library directly, because
// webpack, the asset relocator, forge, or all of them at once will otherwise be
// unable to detect that Nodehun is not a Javascript, but a native module,
// because the dylib is referenced directly in the package.json -- but without
// a file extension.
import Nodehun from 'nodehun/build/Release/Nodehun.node'
// import { Nodehun } from 'nodehun'
import path from 'path'
import { promises as fs } from 'fs'

import { ipcMain, app, shell } from 'electron'
import broadcastIpcMessage from '@common/util/broadcast-ipc-message'
import enumDictFiles, { type DictionaryMetadata } from '@common/util/enum-dict-files'
import ProviderContract from '../provider-contract'
import type LogProvider from '../log'
import type ConfigProvider from '@providers/config'

/**
 * This class loads and unloads dictionaries according to the configuration set
 * by the user on runtime. It provides functions that allow to search all
 * loaded dictionaries for words and even change the dictionaries during runtime.
 */
export default class DictionaryProvider extends ProviderContract {
  private readonly dictionaries: Array<{ metadata: DictionaryMetadata, hunspell: Nodehun }>
  private readonly _userDictionaryPath: string
  private readonly _emitter: EventEmitter
  private _userDictionary: string[]
  private _fileLock: boolean
  private _unwrittenChanges: boolean
  private _cachedAutocorrect: string[]
  private _reloadWanted: boolean
  private _reloadLock: boolean

  constructor (private readonly _logger: LogProvider, private readonly _config: ConfigProvider) {
    super()
    // Array containing all loaded Hunspell dictionaries
    this.dictionaries = []
    // Path to the user dictionary
    this._userDictionaryPath = path.join(app.getPath('userData'), 'user.dic')
    // The user dictionary
    this._userDictionary = ['Zettlr']

    this._cachedAutocorrect = []

    this._emitter = new EventEmitter()

    // If this flag is set, this indicates that a reload is wanted
    this._reloadWanted = false
    this._reloadLock = false // True during reload

    // Flags for writing the file
    this._fileLock = false
    this._unwrittenChanges = false

    ipcMain.handle('dictionary-provider', (event, message) => {
      const terms: string[] = message.terms
      const { command } = message
      if (command === 'get-user-dictionary') {
        return this._userDictionary.map(elem => elem)
      } else if (command === 'set-user-dictionary') {
        const dict = message.payload
        if (!Array.isArray(dict) || !dict.every(d => typeof d === 'string')) {
          throw new Error('[Dictionary Provider] Cannot set user dictionary: Argument was not a string array.')
        }
        this.setUserDictionary(dict)
      } else if (command === 'check') {
        return terms.map(t => this.check(t))
      } else if (command === 'suggest') {
        return terms.map(t => this.suggest(t))
      } else if (command === 'add') {
        return terms.map(t => this.add(t))
      } else if (command === 'open-dictionary-folder') {
        shell.showItemInFolder(path.join(app.getPath('userData'), '/dict'))
      }
    })

    // Reload as soon as the config has been updated
    this._config.on('update', (opt: string) => {
      // Reload the dictionaries (if applicable) ...
      if (opt === 'selectedDicts') {
        this.synchronizeHunspellDictionaries()
          .catch(err => {
            this._logger.error(`[Dictionary Provider] Could not (re)load dictionaries: ${err.message as string}`, err)
          })
      }
      if (opt === 'editor.autoCorrect.replacements') {
        // ... and add cache the autocorrect replacements so they are not seen as "wrong"
        this._cacheAutoCorrectValues()
      }
    })
  }

  async boot (): Promise<void> {
    this._logger.verbose('Dictionary provider booting up ...')

    // Before we do anything, check this provider's config settings.
    const availableDicts = enumDictFiles()
    let selectedDicts = [...this._config.get().selectedDicts]

    // MIGRATION after Zettlr 4.11.1: Dictionaries are no longer loaded based
    // on their tag, but on their full path to give users more freedom. Migrate
    // by checking if a dict looks more like the foldername rather than a path
    let configChanged = false
    for (let i = 0; i < selectedDicts.length; i++) {
      const findByPath = availableDicts.find(d => d.absPath === selectedDicts[i])
      const findByTag = availableDicts.find(d => d.tag === selectedDicts[i])

      if (findByTag !== undefined) {
        // This looks like a tag -> replace with the full path. NOTE: This may
        // switch a user's dictionary from a custom overwrite one to a builtin
        // one. Since this a one-time migration and will be announced in the
        // Changelog, this is fine.
        selectedDicts[i] = findByTag.absPath
        configChanged = true
      } else if (findByPath === undefined) {
        // We couldn't find by tag, but also not by path -> indicates that this
        // dictionary is not available anymore.
        selectedDicts.splice(i, 1)
        --i
        configChanged = true
      }
    }

    if (configChanged) {
      this._config.set('selectedDicts', selectedDicts)
    }

    // Now that the configuration is sane, we can go ahead and load the first
    // batch of files.
    await this.synchronizeHunspellDictionaries()
    await this.loadUserDictionary()
    this._cacheAutoCorrectValues()
  }

  /**
   * Shuts down the provider
   */
  async shutdown (): Promise<void> {
    this._logger.verbose('Dictionary provider shutting down ...')
    await this.persistUserDictionary()
  }

  /**
     * Replaces the current user dictionary with a new one
     * @param {Array} dict The new dictionary.
     * @return {Boolean} Whether or not the call succeeded.
     */
  setUserDictionary (dict: string[]): boolean {
    if (!Array.isArray(dict)) {
      return false
    }

    this._userDictionary = dict
    this._userDictionary = [...new Set(this._userDictionary)]
    this._userDictionary = this._userDictionary.filter(word => word.trim() !== '')
    this.persistUserDictionary()
      .catch(err => {
        this._logger.error(`[Dictionary Provider] Could not persist user dictionary: ${String(err.message)}`, err)
      })

    // Send an invalidation message to the renderer
    broadcastIpcMessage('dictionary-provider', { command: 'invalidate-dict' })

    return true
  }

  /**
   * Caches the autocorrect replacement table in order to mark the replacements
   * as correct.
   */
  _cacheAutoCorrectValues (): void {
    const table = this._config.get().editor.autoCorrect.replacements
    this._cachedAutocorrect = table.map(x => x.value)
  }

  /**
   * (Re)Loads the dictionaries efficiently based upon the selected dictionaries
   * @return {Promise} Does not throw, as we catch errors.
   */
  async synchronizeHunspellDictionaries (): Promise<void> {
    if (this._reloadLock) {
      // Another reload is wanted
      this._reloadWanted = true
      return
    }

    this._reloadWanted = false
    this._reloadLock = true
    let changeWanted = false

    const availableDictionaries = enumDictFiles()

    const { selectedDicts } = this._config.get()

    // Remove selected but non-available dictionaries based on what we actually
    // have.
    const selectedAndAvailableDicts = selectedDicts
      .map(p => availableDictionaries.find(d => d.absPath === p))
      .filter(x => x !== undefined)

    if (selectedAndAvailableDicts.length !== selectedDicts.length) {
      this._config.set('selectedDicts', selectedAndAvailableDicts.map(d => d.absPath))
    }

    // Next, determine any new dictionaries we have to load.
    const dictsToLoad: DictionaryMetadata[] = []

    for (const d of selectedAndAvailableDicts) {
      const loaded = this.dictionaries.find(loaded => loaded.metadata.absPath === d.absPath)
      if (loaded === undefined) {
        this._logger.info(`[Dictionary Provider] Loading previously unselected dictionary ${d.tag}`)
        dictsToLoad.push(d)
        changeWanted = true
      }
    }

    // Then, unload dictionaries we no longer need
    for (let i = 0; i < this.dictionaries.length; i++) {
      const { absPath, tag } = this.dictionaries[i].metadata
      const found = selectedAndAvailableDicts.find(s => s.absPath === absPath)
      if (found === undefined) {
        this._logger.info(`[Dictionary Provider] Unloading dictionary ${tag}`)
        this.dictionaries.splice(i, 1)
        --i
        changeWanted = true
      }
    }

    // Now, load all missing dictionaries
    for (const dictMeta of dictsToLoad) {
      // Wrap in try/catch, since especially Nodehun will throw on incompatible
      // files. This way, we only load what we can, and log errors for
      // problematic dicts.
      try {
        // Re-hydrate __dirname variables with the actual dirname again. This is
        // necessary since on some systems, the executable path may always
        // change.
        const actualPath = dictMeta.absPath.startsWith('__dirname')
          ? dictMeta.absPath.replace('__dirname', __dirname)
          : dictMeta.absPath

        const aff = await fs.readFile(path.join(actualPath, dictMeta.aff))
        const dic = await fs.readFile(path.join(actualPath, dictMeta.dic))
        if (aff.length === 0 || dic.length === 0) {
          throw new Error('Aff and/or Dic file was empty.')
        }
        this.dictionaries.push({ metadata: dictMeta, hunspell: new Nodehun(aff, dic) })
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown error'
        this._logger.error(`[Dictionary Provider] Could not load dictionary ${dictMeta.tag}: ${msg}`, err)
      }
    }

    if (changeWanted) {
      // If we had to change something in the loaded dictionaries, indicate this.
      this._emitter.emit('update', this.dictionaries.map(d => d.metadata.absPath))
      this._logger.info(`[Dictionary Provider] Loaded dictionaries: ${this.dictionaries.map(d => d.metadata.tag).join(', ')}`)

      // Send an invalidation message to the renderer
      broadcastIpcMessage('dictionary-provider', { command: 'invalidate-dict' })
    }

    this._reloadLock = false
    if (this._reloadWanted) {
      await this.synchronizeHunspellDictionaries()
    }
  }

  /**
   * Loads the user dictionary from file.
   */
  async loadUserDictionary (): Promise<void> {
    try {
      await fs.lstat(this._userDictionaryPath)
    } catch (err) {
      // Create a new file and add the current user dictionary to it
      await this.persistUserDictionary()
    }

    const fileContents = await fs.readFile(this._userDictionaryPath, 'utf8')
    this._userDictionary = fileContents.split('\n')

    // String.split() returns an array with one empty string if the file is
    // empty, so we need to perform in total two operations: Make a set out of
    // it (remove duplicates) and remove empty strings
    this._userDictionary = [...new Set(this._userDictionary)]
    this._userDictionary = this._userDictionary.filter(elem => elem.trim() !== '')

    // If the user dictionary is empty, the split will not create an array
    // Send an invalidation message to the renderer so that it reloads all words
    broadcastIpcMessage('dictionary-provider', { command: 'invalidate-dict' })
  }

  /**
   * Persists the user dictionary to disk
   */
  private async persistUserDictionary (): Promise<void> {
    if (this._fileLock) {
      // If there is a file lock, set the changes flag and abort
      this._unwrittenChanges = true
      return
    }

    // Initiate the filelock, write, release the lock
    const data = this._userDictionary.join('\n')
    this._fileLock = true
    this._unwrittenChanges = false // NOTE that this has to come before the writing
    await fs.writeFile(this._userDictionaryPath, data)
    this._fileLock = false

    // After we're done, check if someone tried to call the function in the
    // meantime. If so, the flag will be true by now: immediately call it again.
    if (this._unwrittenChanges) {
      return await this.persistUserDictionary()
    }
  }

  /**
   * Checks the given term against the dictionaries and determines whether its
   * accurate.
   *
   * @param   {string}   term  The word/term to check
   *
   * @return  {boolean}        True if the word was confirmed by any dictionary.
   */
  check (term: string): boolean {
    if (this._reloadLock || this.dictionaries.length === 0) {
      return true
    }

    // First, check the small tables: user dictionary and replacement table
    if (this._cachedAutocorrect.includes(term)) {
      return true
    }

    if (this._userDictionary.includes(term)) {
      return true
    }

    // Next, check the big dictionaries
    for (const { hunspell } of this.dictionaries) {
      if (hunspell.spellSync(term)) {
        return true
      }
    }

    return false
  }

  /**
   * Returns an array of possible suggestions for the given word.
   * @param  {String} term The term or word to check for.
   * @return {Array}      An array containing all returned possible alternatives.
   */
  suggest (term: string): string[] {
    if (this._reloadLock || this.dictionaries.length === 0) {
      return []
    }

    const suggestions: string[] = []
    for (const { hunspell } of this.dictionaries) {
      suggestions.push(...(hunspell.suggestSync(term) ?? []))
    }

    return suggestions
  }

  /**
   * Adds the given term to the user dictionary
   * @param {String} term The term to add
   */
  add (term: string): boolean {
    term = term.trim()
    if (term === '') {
      return false
    }

    // Adds the given term to the user dictionary
    if (!this._userDictionary.includes(term)) {
      this._userDictionary.push(term)
      this.persistUserDictionary()
        .catch(err => {
          this._logger.error(`[Dictionary Provider] Could not persist user dictionary: ${String(err.message)}`, err)
        })
      // Send an invalidation message to the renderer so that it reloads all words
      broadcastIpcMessage('dictionary-provider', { command: 'invalidate-dict' })

      return true
    }

    return false
  }
}
