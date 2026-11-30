// 记忆目录上的全部读写。布局：
//
//   memory/MEMORY.md          索引，每行 `- [Title](file.md) — hook`
//   memory/<name>.md          生效的记忆
//   memory/inbox/<name>.md    待审条目：不进索引，守卫禁止读取
//   memory/.cmmr/             插件私有数据（墓碑），不注入、守卫禁止读取
//
// 写文件一律先写临时文件再改名；索引只做逐行增删改，别的行不动——Claude Code 可能同时在用这个目录。

import { withFileLock } from '@deepseek-ai/dsh-atomic-write'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseEntry, serializeEntry, type MemoryEntry } from './entry.ts'

export const INDEX_FILE = 'MEMORY.md'
export const INBOX_DIR = 'inbox'
export const PRIVATE_DIR = '.cmmr'
export const TOMBSTONE_FILE = 'tombstones.jsonl'

export interface IndexLine {
  title: string
  file: string
  hook: string
}

// 分隔符接受 em dash / en dash / 连字符，写出时统一用 em dash。
const INDEX_LINE = /^- \[(.+?)\]\(([^)\s/\\]+\.md)\)\s+[—–-]\s+(.+)$/

export function parseIndexLine(line: string): IndexLine | undefined {
  const match = INDEX_LINE.exec(line.trim())
  if (match === null) return undefined
  return { title: match[1]!, file: match[2]!, hook: match[3]!.trim() }
}

export function formatIndexLine(line: IndexLine): string {
  return `- [${line.title}](${line.file}) — ${line.hook}`
}

function readText(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return undefined
  }
}

function writeAtomic(path: string, text: string): void {
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    writeFileSync(temp, text, 'utf8')
    renameSync(temp, path)
  } finally {
    rmSync(temp, { force: true })
  }
}

function currentText(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

interface FileChange {
  path: string
  before: string | undefined
  after: string
}

// 最后一步移走来源文件。任何一步失败，都恢复已经替换的正文和索引。
function commitChanges(changes: FileChange[], finish?: () => void): void {
  const written: FileChange[] = []
  try {
    for (const change of changes) {
      if (change.before === change.after) continue
      writeAtomic(change.path, change.after)
      written.push(change)
    }
    finish?.()
  } catch (error) {
    for (const { path, before } of written.reverse()) {
      if (before === undefined) rmSync(path)
      else writeAtomic(path, before)
    }
    throw error
  }
}

function mergeBodies(target: string, source: string): string {
  const first = target.replaceAll('\r\n', '\n').trim()
  const second = source.replaceAll('\r\n', '\n').trim()
  // 整块正文参与比较，以保留 Markdown 列表、代码块及其内部空行。
  const includesBody = (full: string, body: string) => `\n\n${full}\n\n`.includes(`\n\n${body}\n\n`)
  if (!second || includesBody(first, second)) return target
  if (!first || includesBody(second, first)) return source
  return `${first}\n\n${second}`
}

function isIndexFile(file: string): boolean {
  return process.platform === 'linux' ? file === INDEX_FILE : file.toLowerCase() === INDEX_FILE.toLowerCase()
}

export function isEntryName(name: string): boolean {
  return name.length > 0 && !/[\\/:*?"<>|\x00-\x1f]/u.test(name) && !/^\.+$/.test(name) && !isIndexFile(`${name}.md`)
    && !(process.platform === 'win32' && /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))
}

export function fileNameOf(name: string): string {
  if (!isEntryName(name)) {
    throw new Error('记忆名必须是单个文件名，且不能使用索引名或设备名。')
  }
  return `${name}.md`
}

export interface Tombstone {
  name: string
  title: string
  description: string
  explanation: string
  deletedAt: string
  model?: string
  sessionId?: string
}

export interface IndexSnapshot {
  // 格式合法、且目标文件存在并能解析的行，按索引里的顺序。
  valid: { line: IndexLine; entry: MemoryEntry }[]
  // 被丢弃的行数（自由文本、坏链接、坏 frontmatter）；空行不算。
  dropped: number
}

export class MemoryStore {
  constructor(readonly dir: string) {}

  withWriteLock<T>(operation: () => T, signal?: AbortSignal): Promise<T> {
    mkdirSync(dirname(this.dir), { recursive: true })
    return withFileLock(this.dir, async () => operation(), { signal })
  }

  get indexPath(): string {
    return join(this.dir, INDEX_FILE)
  }

  get inboxDir(): string {
    return join(this.dir, INBOX_DIR)
  }

  get tombstonePath(): string {
    return join(this.dir, PRIVATE_DIR, TOMBSTONE_FILE)
  }

  entryPath(name: string): string {
    return join(this.dir, fileNameOf(name))
  }

  inboxPath(name: string): string {
    return join(this.inboxDir, fileNameOf(name))
  }

  private rawIndexLines(): string[] {
    const text = readText(this.indexPath)
    if (text === undefined) return []
    const lines = text.split(/\r?\n/)
    while (lines.length > 0 && lines.at(-1) === '') lines.pop()
    return lines
  }

  private writeIndex(lines: string[]): void {
    mkdirSync(this.dir, { recursive: true })
    writeAtomic(this.indexPath, lines.length > 0 ? `${lines.join('\n')}\n` : '')
  }

  read(name: string): MemoryEntry | undefined {
    const text = readText(this.entryPath(name))
    if (text === undefined) return undefined
    const parsed = parseEntry(text)
    return parsed.ok ? parsed.entry : undefined
  }

  readInbox(name: string): MemoryEntry | undefined {
    const text = readText(this.inboxPath(name))
    if (text === undefined) return undefined
    const parsed = parseEntry(text)
    return parsed.ok ? parsed.entry : undefined
  }

  namesIn(dir: 'active' | 'inbox'): string[] {
    const path = dir === 'active' ? this.dir : this.inboxDir
    try {
      return readdirSync(path, { withFileTypes: true })
        .filter(item => item.isFile() && item.name.endsWith('.md') && !isIndexFile(item.name))
        .map(item => item.name.slice(0, -3)).sort()
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  listActive(): MemoryEntry[] {
    return this.namesIn('active').flatMap(name => {
      const parsed = parseEntry(readText(join(this.dir, `${name}.md`)) ?? '')
      return parsed.ok ? [parsed.entry] : []
    })
  }

  listInbox(): MemoryEntry[] {
    return this.namesIn('inbox').flatMap(name => {
      const parsed = parseEntry(readText(join(this.inboxDir, `${name}.md`)) ?? '')
      return parsed.ok ? [parsed.entry] : []
    })
  }

  // 索引里能注入的部分：只收格式合法、目标文件在且能解析的行。
  snapshotIndex(): IndexSnapshot {
    const valid: IndexSnapshot['valid'] = []
    const seen = new Set<string>()
    let dropped = 0
    for (const raw of this.rawIndexLines()) {
      if (raw.trim() === '') continue
      const line = parseIndexLine(raw)
      if (line === undefined || seen.has(line.file)) {
        dropped += 1
        continue
      }
      const text = readText(join(this.dir, line.file))
      const parsed = text === undefined ? undefined : parseEntry(text)
      if (parsed === undefined || !parsed.ok) {
        dropped += 1
        continue
      }
      seen.add(line.file)
      valid.push({ line, entry: parsed.entry })
    }
    return { valid, dropped }
  }

  private removeIndexLine(file: string): void {
    const lines = this.rawIndexLines()
    const kept = lines.filter(raw => parseIndexLine(raw)?.file !== file)
    if (kept.length !== lines.length) this.writeIndex(kept)
  }

  // 写入生效区并维护索引行。同名即覆盖。
  saveActive(entry: MemoryEntry, index: { title: string; hook: string }): void {
    this.publish(entry, index)
  }

  private publish(entry: MemoryEntry, index: { title: string; hook: string }, finish?: () => void): MemoryEntry {
    mkdirSync(this.dir, { recursive: true })
    const { pending: _pending, ...active } = entry
    const path = this.entryPath(entry.name)
    const file = fileNameOf(entry.name)
    const before = currentText(this.indexPath)
    const lines = before?.split(/\r?\n/) ?? []
    while (lines.at(-1) === '') lines.pop()
    const formatted = formatIndexLine({ ...index, file })
    const parsed = parseIndexLine(formatted)
    if (/[\r\n]/.test(formatted) || parsed?.file !== file || parsed.title !== index.title || parsed.hook !== index.hook) {
      throw new Error('记忆的标题、文件名和提要无法生成有效的索引行。')
    }
    const at = lines.findIndex(raw => parseIndexLine(raw)?.file === file)
    if (at >= 0) lines[at] = formatted
    else lines.push(formatted)
    const newline = before?.includes('\r\n') ? '\r\n' : '\n'
    commitChanges([
      { path, before: currentText(path), after: serializeEntry(active) },
      { path: this.indexPath, before, after: lines.join(newline) + newline },
    ], finish)
    return active
  }

  // 写入 inbox：不碰索引、不碰生效区的同名文件。
  saveInbox(entry: MemoryEntry, index: { title: string; hook: string }): void {
    mkdirSync(this.inboxDir, { recursive: true })
    writeAtomic(this.inboxPath(entry.name), serializeEntry({ ...entry, pending: index }))
  }

  // 审核通过：inbox → 生效区 + 索引行。
  promote(name: string): MemoryEntry | undefined {
    const entry = this.readInbox(name)
    if (entry === undefined || entry.pending === undefined) return undefined
    if (entry.name !== name) throw new Error('待审文件名与 frontmatter 的 name 不一致。')
    return this.publish(entry, entry.pending, () => rmSync(this.inboxPath(name)))
  }

  discardInbox(name: string): boolean {
    if (!existsSync(this.inboxPath(name))) return false
    rmSync(this.inboxPath(name), { force: true })
    return true
  }

  private archive(path: string, name: string): void {
    const trash = join(this.dir, PRIVATE_DIR, 'trash')
    mkdirSync(trash, { recursive: true })
    renameSync(path, join(trash, `${name}.${randomUUID()}.md`))
  }

  merge(sourceName: string, targetName: string, options: { fromInbox: boolean; preview: boolean }): MemoryEntry {
    const sourcePath = options.fromInbox ? this.inboxPath(sourceName) : this.entryPath(sourceName)
    const targetPath = this.entryPath(targetName)
    const targetFile = fileNameOf(targetName)
    const sourceFile = fileNameOf(sourceName)
    if (sourcePath === targetPath) throw new Error('合并需要两条不同的记忆。')

    if (!this.namesIn(options.fromInbox ? 'inbox' : 'active').includes(sourceName)) {
      throw new Error(`找不到来源文件：${sourceFile}。`)
    }
    if (!this.namesIn('active').includes(targetName)) throw new Error(`找不到要保留的文件：${targetFile}。`)
    const source = options.fromInbox ? this.readInbox(sourceName) : this.read(sourceName)
    if (!source) throw new Error(`找不到可读取的来源记忆：${sourceName}。`)
    const original = readFileSync(targetPath, 'utf8')
    const target = parseEntry(original)
    const index = currentText(this.indexPath) ?? ''
    const lines = index.split(/\r?\n/)
    if (!target.ok || !lines.some(line => parseIndexLine(line)?.file === targetFile)) {
      throw new Error(`保留项必须是已进入索引的生效记忆：${targetName}。`)
    }

    const body = mergeBodies(target.entry.body, source.body)
    const anchors = [...new Set([...target.entry.anchors, ...source.anchors])]
    const changed = body !== target.entry.body || anchors.length !== target.entry.anchors.length
      || anchors.some((anchor, index) => anchor !== target.entry.anchors[index])
    const merged = { ...target.entry, body, anchors }
    if (options.preview) return merged

    // 来源最后归档。中断后仍可按原名重试，已并入的正文和锚点不会再追加。
    const kept = options.fromInbox ? lines : lines.filter(raw => parseIndexLine(raw)?.file !== sourceFile)
    if (changed) merged.modified = new Date().toISOString()
    commitChanges([
      { path: targetPath, before: original, after: changed ? serializeEntry(merged) : original },
      { path: this.indexPath, before: index, after: kept.length === lines.length ? index : kept.join(index.includes('\r\n') ? '\r\n' : '\n') },
    ], () => this.archive(sourcePath, sourceName))
    return merged
  }

  // 删除生效的记忆及其索引行。返回被删条目与它的索引行（供墓碑使用）。
  deleteActive(name: string): { entry?: MemoryEntry; line?: IndexLine } | undefined {
    const path = this.entryPath(name)
    if (!existsSync(path)) return undefined
    const entry = this.read(name)
    const file = fileNameOf(name)
    const line = this.rawIndexLines().map(parseIndexLine).find(item => item?.file === file)
    // 不直接删：挪进私有目录的 trash，误删可以手工找回。
    this.archive(path, name)
    this.removeIndexLine(file)
    return { ...entry !== undefined ? { entry } : {}, ...line !== undefined ? { line } : {} }
  }

  readTombstones(): Tombstone[] {
    const text = readText(this.tombstonePath)
    if (text === undefined) return []
    const stones: Tombstone[] = []
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue
      try {
        const value = JSON.parse(line) as Tombstone
        if (typeof value.name === 'string' && typeof value.explanation === 'string') stones.push(value)
      } catch {
        // 坏行跳过：墓碑文件只追加，单行损坏不该让整个文件失效。
      }
    }
    return stones
  }

  addTombstone(stone: Tombstone): void {
    mkdirSync(join(this.dir, PRIVATE_DIR), { recursive: true })
    const existing = readText(this.tombstonePath) ?? ''
    writeAtomic(this.tombstonePath, `${existing}${JSON.stringify(stone)}\n`)
  }
}
