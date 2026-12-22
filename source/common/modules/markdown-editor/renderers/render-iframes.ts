/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        iFrame renderer
 * CVM-Role:        View
 * Maintainer:      Hendrik Erz
 * License:         GNU GPL v3
 *
 * Description:     This extension renders iframe elements, respecting Zettlr's
 *                  internal whitelist of allowed hostnames.
 *
 * END HEADER
 */

import { renderBlockWidgets } from './base-renderer'
import { type SyntaxNodeRef, type SyntaxNode } from '@lezer/common'
import { WidgetType, EditorView } from '@codemirror/view'
import { type EditorState } from '@codemirror/state'
import { trans } from 'source/common/i18n-renderer'

/**
 * Returns an iframe element with the given source as its src attribute.
 *
 * @param   {string}             source  The URL to whatever needs to be displayed.
 *
 * @return  {HTMLIFrameElement}          The iframe element
 */
function getIframe (source: string): HTMLIFrameElement {
  const elem = document.createElement('iframe')
  // By providing the `sandbox` argument, we place the iframe inside a sandbox.
  // Without this argument, the iframe runs with the same permissions and access
  // as the main window, which allows iframes to access the entire JavaScript
  // context of the main window, which includes the IPC API which can allow them
  // to issue various commands as if they were the user.
  // We only grant iframes the ability to run scripts (but in their own isolated
  // context), such that YouTube embeds etc. will function properly.
  // This fixes GHSA-h48v-4cww-f8p8.
  elem.sandbox = 'allow-scripts'
  elem.src = source
  return elem
}

/**
 * Returns the generic iframe wrapper for both iframes and the warning.
 *
 * @return  {HTMLDivElement}  The wrapper element
 */
function getIframeWrapper (): HTMLDivElement {
  const wrapper = document.createElement('div')
  wrapper.classList.add('iframe-wrapper')
  return wrapper
}

/**
 * Creates a warning for the given source and hostname, so that the user needs
 * to take action if they want to see the iframe rendered.
 *
 * @param   {string}          source    The full URL to the source
 * @param   {string}          hostname  The hostname part of the URL
 *
 * @return  {HTMLDivElement}            The placeholder element
 */
function getPlaceholder (source: string, hostname: string): HTMLDivElement {
  const wrapper = getIframeWrapper()
  const info = document.createElement('p')
  // We need the hostname to be in bold. To keep the string translatable, we use
  // a fixed string to split the message and turn the hostname bold.
  const rawMessage = trans('iframe elements can contain malicious code. The hostname %s is not yet trusted. Do you wish to render this iframe?', '$HOSTNAME')
  const [ part1, part2 ] = rawMessage.split('$HOSTNAME')
  const elem1 = document.createTextNode(part1)
  const elem2 = document.createTextNode(part2)
  const strong = document.createElement('strong')
  strong.textContent = hostname
  info.appendChild(elem1)
  info.appendChild(strong)
  info.appendChild(elem2)

  const renderAlways = document.createElement('button')
  renderAlways.textContent = trans('Always render iframes from %s', hostname)
  const renderOnce = document.createElement('button')
  renderOnce.textContent = trans('Render this time only')

  wrapper.appendChild(info)
  wrapper.appendChild(renderAlways)
  wrapper.appendChild(renderOnce)

  renderOnce.onclick = (event) => {
    // Render the iFrame, but only this time
    const iframe = getIframe(source)
    wrapper.innerHTML = ''
    wrapper.appendChild(iframe)
  }

  renderAlways.onclick = (event) => {
    // Render the iFrame and also add the hostname to the whitelist
    const iframe = getIframe(source)
    wrapper.innerHTML = ''
    wrapper.appendChild(iframe)

    const currentWhitelist: string[] = window.config.get('system.iframeWhitelist')
    currentWhitelist.push(hostname)
    window.config.set('system.iframeWhitelist', currentWhitelist)
  }

  return wrapper
}

/**
 * Returns an info element that describes an error message instead of showing
 * the iframe.
 *
 * @param   {string}          infoMessage    The message to display
 * @param   {string}          strongMessage  Optional, shows a strong message if applicable
 *
 * @return  {HTMLDivElement}                 The DOM element
 */
function createErrorMessageContainer (infoMessage: string, strongMessage?: string): HTMLDivElement {
  const wrapper = getIframeWrapper()
  const info = document.createElement('p')
  info.textContent = infoMessage
  wrapper.appendChild(info)

  if (strongMessage !== undefined) {
    const strongContainer = document.createElement('p')
    const strong = document.createElement('strong')
    strong.textContent = strongMessage
    strongContainer.appendChild(strong)
    wrapper.appendChild(strongContainer)
  }

  return wrapper
}

class IFrameWidget extends WidgetType {
  constructor (readonly source: string, readonly node: SyntaxNode) {
    super()
  }

  eq (other: IFrameWidget): boolean {
    return other.source === this.source
  }

  toDOM (_view: EditorView): HTMLElement {
    try {
      new URL(this.source)
    } catch (e) {
      return createErrorMessageContainer(trans('Cannot show iframe: Invalid URL'), this.source)
    }

    let { hostname, protocol } = new URL(this.source)

    // For better security, we only allow http(s) and local connections.
    if (![ 'http:', 'https:', 'safe-file:' ].includes(protocol.toLowerCase())) {
      return createErrorMessageContainer(trans('Cannot show iframe: Unsupported protocol'), this.source)
    }

    // If the user wishes to preview an iframe from their own machine, this can
    // have no hostname (happens with, e.g., file://-links)
    if (hostname.trim() === '') {
      hostname = 'localhost'
    }

    // Check if the hostname is part of our whitelist. If so, render it directly
    // Otherwise, render a placeholder instead.
    const whitelist: string[] = window.config.get('system.iframeWhitelist')

    if (whitelist.includes(hostname)) {
      const wrapper = getIframeWrapper()
      const iframe = getIframe(this.source)
      wrapper.appendChild(iframe)
      return wrapper
    } else {
      return getPlaceholder(this.source, hostname)
    }
  }

  ignoreEvent (event: Event): boolean {
    if (event instanceof MouseEvent) {
      return true
    }

    return false
  }
}

function shouldHandleNode (node: SyntaxNodeRef): boolean {
  return node.type.name === 'HTMLBlock'
}

function createWidget (state: EditorState, node: SyntaxNodeRef): IFrameWidget|undefined {
  // Get the actual link contents, extract title and URL and create a
  // replacement widget
  const block = state.sliceDoc(node.from, node.to)
  const match = /^<iframe .*?src="(.+?)".*?>.*?<\/iframe>$/i.exec(block)
  if (match === null) {
    return undefined // e.g., if it was no iframe, or there was no source
  }

  const source = match[1]

  return new IFrameWidget(source, node.node)
}

export const renderIframes = [
  renderBlockWidgets(shouldHandleNode, createWidget),
  EditorView.baseTheme({
    '.iframe-wrapper': {
      backgroundColor: 'rgb(240, 240, 240)',
      borderRadius: '4px',
      padding: '20px'
    },
    '&dark .iframe-wrapper': {
      backgroundColor: 'rgb(80, 80, 90)'
    }
  })
]
