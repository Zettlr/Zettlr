/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        promptDialog
 * CVM-Role:        Utility function
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     Prompts the user with some information
 *
 * END HEADER
 */

import {
  dialog,
  type BrowserWindow,
  type MessageBoxOptions,
  type MessageBoxReturnValue
} from 'electron'
import { trans } from '@common/i18n-main'

/**
 * How many lines of a list `detail` to show before summarizing the rest, so
 * that a long list of files cannot overflow the dialog.
 */
const MAX_DETAIL_LINES = 5

/**
 * Displays a prompt to ask the user if they want to save the files first
 *
 * @param   {BrowserWindow|null}  win       The window to attach to
 * @param   {string|string[]}     [detail]  An optional string to display in the
 *                                          `detail` section of the dialogue. A
 *                                          list is shown one entry per line, and
 *                                          shortened if it is too long.
 */
export default async function askSaveChanges (win: BrowserWindow|null, detail?: string|string[]): Promise<MessageBoxReturnValue> {
  if (Array.isArray(detail)) {
    const shown = detail.slice(0, MAX_DETAIL_LINES)
    if (detail.length > shown.length) {
      shown.push(trans('… and %s more', detail.length - shown.length))
    }
    detail = shown.join('\n')
  }

  const boxOptions: MessageBoxOptions = {
    type: 'warning',
    buttons: [
      trans('Yes'), // 0: Save all changes
      trans('No'), // 1: Omit all changes
      trans('Cancel') // 2: Abort whatever is happening
    ],
    defaultId: 0,
    cancelId: 2, // If the user cancels, do not omit (the default) but actually cancel
    title: trans('Unsaved changes'),
    message: trans('There are unsaved changes. Do you want to save them first?'),
    detail,
  }

  // DEBUG: Trying to resolve bug #1645, which seems to relate to modal status
  // vs. promise awaits. UPDATE 2024-03-11: In response to #4952, removing the
  // platform check again.
  if (win !== null) {
    return await dialog.showMessageBox(win, boxOptions)
  } else {
    return await dialog.showMessageBox(boxOptions)
  }
}
