/**
 * @ignore
 * BEGIN HEADER
 *
 * Contains:        collectDirectorySubtree
 * CVM-Role:        Utility Function
 * Maintainer:      Hartmut Gawehn
 * License:         GNU GPL v3
 *
 * Description:     Collects a directory subtree using descriptor
 *                  parent relationships instead of path comparisons.
 *
 * END HEADER
 */
import type { AnyDescriptor } from 'source/types/common/fsal'

/**
 * Collects a directory and all its descendant directories
 * using the parent relationships provided by the descriptors.
 */
export function collectDirectorySubtree (
  root: string,
  descriptors: Iterable<Pick<AnyDescriptor, 'path' | 'dir' | 'type'>>
): Set<string> {
  const childrenByParent = new Map<string, string[]>()

  for (const descriptor of descriptors) {
    if (descriptor.type !== 'directory') {
      continue
    }

    const children = childrenByParent.get(descriptor.dir) ?? []
    children.push(descriptor.path)
    childrenByParent.set(descriptor.dir, children)
  }

  const subtree = new Set<string>()
  const pending = [root]

  while (pending.length > 0) {
    const path = pending.pop()!

    if (subtree.has(path)) {
      continue
    }

    subtree.add(path)

    for (const child of childrenByParent.get(path) ?? []) {
      pending.push(child)
    }
  }

  return subtree
}
