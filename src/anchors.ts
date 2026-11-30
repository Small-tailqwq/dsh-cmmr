// 证据锚点：记忆依赖的仓库事实，写成 `相对路径` 或 `相对路径#字面串`。
// 只做存在性检查（文件在不在、字面串还在不在文件里），不执行任何命令。

import { readFileSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'

export const MAX_ANCHORS = 5
// 找字面串时最多读这么大的文件；更大的文件只查存在。
const MAX_SCAN_BYTES = 2 * 1024 * 1024

export interface AnchorStatus {
  anchor: string
  ok: boolean
  reason?: string
}

export function splitAnchor(anchor: string): { path: string; literal?: string } {
  const at = anchor.indexOf('#')
  if (at < 0) return { path: anchor.trim() }
  const literal = anchor.slice(at + 1)
  return { path: anchor.slice(0, at).trim(), ...literal.length > 0 ? { literal } : {} }
}

// 锚点必须落在检出根之内：绝对路径和 `..` 逃逸都不接受。
export function anchorFormatError(anchor: string): string | undefined {
  const { path } = splitAnchor(anchor)
  if (path.length === 0) return '路径为空'
  if (isAbsolute(path) || /^[a-zA-Z]:/.test(path)) return '必须是相对仓库根的路径'
  const rel = relative('.', resolve('.', path))
  if (rel.startsWith('..')) return '不能指到仓库之外'
  return undefined
}

// 字面串检查结果按「路径 + mtime + size」缓存：每步请求都会重查，文件没变就不重读。
const scanCache = new Map<string, { stamp: string; text: string }>()

export function checkAnchor(root: string, anchor: string): AnchorStatus {
  const formatError = anchorFormatError(anchor)
  if (formatError !== undefined) return { anchor, ok: false, reason: formatError }
  const { path, literal } = splitAnchor(anchor)
  const full = resolve(root, path)
  let stat
  try {
    stat = statSync(full)
  } catch {
    return { anchor, ok: false, reason: `${path} 不存在` }
  }
  if (literal === undefined) return { anchor, ok: true }
  if (!stat.isFile()) return { anchor, ok: false, reason: `${path} 不是文件，无法查找 ${JSON.stringify(literal)}` }
  if (stat.size > MAX_SCAN_BYTES) return { anchor, ok: true }
  const stamp = `${stat.mtimeMs}:${stat.size}`
  let cached = scanCache.get(full)
  if (cached === undefined || cached.stamp !== stamp) {
    try {
      cached = { stamp, text: readFileSync(full, 'utf8') }
    } catch {
      return { anchor, ok: false, reason: `${path} 读取失败` }
    }
    scanCache.set(full, cached)
  }
  return cached.text.includes(literal)
    ? { anchor, ok: true }
    : { anchor, ok: false, reason: `${path} 里已找不到 ${JSON.stringify(literal)}` }
}

export function checkAnchors(root: string, anchors: readonly string[]): AnchorStatus[] {
  return anchors.map(anchor => checkAnchor(root, anchor))
}
