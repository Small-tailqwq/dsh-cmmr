// 记忆目录定位：与 Claude Code 完全一致的 `~/.claude/projects/<key>/memory/`。
//
// 两条规则都在 Claude Code 2.1.304 上实测过（2026-11-12）：
// 1. key = 路径里每个非 [a-zA-Z0-9] 的 UTF-16 码元换成一个 `-`（中文、空格、`_`、`.`、分隔符都算）。
// 2. 记忆目录按「git 主仓库根」算，不按 cwd：仓库子目录和 worktree 都落到主仓库的 key 下；
//    不在 git 仓库里才用 cwd。

import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'

// 超过这个长度，Claude Code 把 key 截成前 200 个字符，再接 `-` 和原始路径的哈希。
// 2026-11-12 在 Claude Code 2.1.304 上实测（203 字符的路径）：目录名 = 前 200 字符 + `-hsjb9n`，
// 哈希 = 原始路径（未替换字符）的 Java String.hashCode 取绝对值转 36 进制。
export const MAX_KEY_LENGTH = 200

export function projectKey(path: string): string {
  const key = path.replace(/[^a-zA-Z0-9]/g, '-')
  if (key.length <= MAX_KEY_LENGTH) return key
  let hash = 0
  for (let i = 0; i < path.length; i++) hash = ((hash << 5) - hash + path.charCodeAt(i)) | 0
  return `${key.slice(0, MAX_KEY_LENGTH)}-${Math.abs(hash).toString(36)}`
}

// Windows 盘符统一成大写：Claude Code 建出来的目录都是大写盘符。
export function normalizeRoot(path: string): string {
  const trimmed = path.length > 3 ? path.replace(/[\\/]+$/, '') : path
  return /^[a-z]:/.test(trimmed) ? trimmed[0]!.toUpperCase() + trimmed.slice(1) : trimmed
}

export interface ProjectLocation {
  // 当前检出的根（worktree 就是 worktree 自己的根）：证据锚点相对它解析。
  readonly checkoutRoot: string
  // 记忆归属的根（worktree 映射回主仓库）。
  readonly memoryRoot: string
}

// 从 cwd 向上找 `.git`。`.git` 是目录 → 这就是主仓库根；是文件（worktree）→ 读 gitdir，再经
// `commondir` 找到主仓库的 `.git`，它的父目录是主仓库根。读不懂的 `.git` 文件按普通仓库根处理。
export function locateProject(cwd: string): ProjectLocation {
  let dir = resolve(cwd)
  for (;;) {
    const dotGit = join(dir, '.git')
    if (existsSync(dotGit)) {
      const checkoutRoot = normalizeRoot(dir)
      return { checkoutRoot, memoryRoot: normalizeRoot(mainRepoRoot(dir, dotGit) ?? dir) }
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  const root = normalizeRoot(resolve(cwd))
  return { checkoutRoot: root, memoryRoot: root }
}

function mainRepoRoot(dir: string, dotGit: string): string | undefined {
  try {
    if (statSync(dotGit).isDirectory()) return dir
    const match = /^gitdir:\s*(.+)\s*$/m.exec(readFileSync(dotGit, 'utf8'))
    if (match === null) return undefined
    const gitDir = isAbsolute(match[1]!) ? match[1]! : resolve(dir, match[1]!)
    const commonFile = join(gitDir, 'commondir')
    if (!existsSync(commonFile)) return undefined
    const common = readFileSync(commonFile, 'utf8').trim()
    const commonDir = isAbsolute(common) ? common : resolve(gitDir, common)
    return dirname(commonDir)
  } catch {
    return undefined
  }
}

export function defaultClaudeHome(): string {
  const configured = process.env.CLAUDE_CONFIG_DIR
  return configured !== undefined && configured.length > 0 ? configured : join(homedir(), '.claude')
}

export interface MemoryLocation extends ProjectLocation {
  readonly key: string
  readonly memoryDir: string
}

export function locateMemory(cwd: string, claudeHome: string = defaultClaudeHome()): MemoryLocation {
  const project = locateProject(cwd)
  const key = projectKey(project.memoryRoot)
  return { ...project, key, memoryDir: join(claudeHome, 'projects', key, 'memory') }
}

// root = 记忆目录本身；container = 包住记忆目录的上层（项目目录、projects、Claude 配置目录）——递归搜索它们会搜进 inbox。
export type MemoryPathKind = 'none' | 'index' | 'entry' | 'inbox' | 'private' | 'root' | 'container' | 'other'

// 判断一个绝对路径落在记忆目录的哪一块（任意项目的记忆目录都算），守卫用。
export function classifyMemoryPath(claudeHome: string, absolutePath: string): MemoryPathKind {
  const norm = (value: string): string => value.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase()
  const base = `${norm(claudeHome)}/projects/`
  const path = norm(absolutePath)
  if (`${path}/` === base || path === norm(claudeHome)) return 'container'
  if (!path.startsWith(base)) return 'none'
  const parts = path.slice(base.length).split('/')
  if (parts.length === 1) return 'container'
  if (parts[1] !== 'memory') return 'none'
  const rest = parts.slice(2)
  if (rest.length === 0) return 'root'
  if (rest[0] === 'inbox') return 'inbox'
  if (rest[0] === '.cmmr') return 'private'
  if (rest.length === 1 && rest[0] === 'memory.md') return 'index'
  if (rest.length === 1 && rest[0]!.endsWith('.md')) return 'entry'
  return 'other'
}
