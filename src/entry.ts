// 一条记忆 = 一个 .md 文件：YAML frontmatter（name / description / metadata.type …）+ 正文。
// 格式与 Claude Code 写出来的文件一致；不认识的字段原样保留。

import { parse, stringify } from 'yaml'

export const MEMORY_TYPES = ['user', 'feedback', 'project', 'reference'] as const
export type MemoryType = (typeof MEMORY_TYPES)[number]

export const TRIGGERS = ['user_request', 'user_correction', 'project_constraint'] as const
export type Trigger = (typeof TRIGGERS)[number]

// 写入来源：哪个模型、因为什么、凭什么写的。Claude Code 不认识这个字段，但会原样留着。
export interface Origin {
  tool: 'dsh-cmmr'
  model?: string
  trigger: Trigger
  evidence?: string
  userQuote?: string
}

// 仅 inbox 里的待审条目带着：转正时用它生成索引行，然后删掉。
export interface PendingIndex {
  title: string
  hook: string
}

export interface MemoryEntry {
  name: string
  description: string
  type: MemoryType
  body: string
  anchors: string[]
  origin?: Origin
  originSessionId?: string
  modified?: string
  pending?: PendingIndex
  // frontmatter 里我们不解释的其余内容（顶层与 metadata 下各一份），序列化时写回。
  extra: Record<string, unknown>
  extraMetadata: Record<string, unknown>
}

export type ParseResult =
  | { ok: true; entry: MemoryEntry }
  | { ok: false; error: string }

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isMemoryType(value: unknown): value is MemoryType {
  return typeof value === 'string' && (MEMORY_TYPES as readonly string[]).includes(value)
}

export function parseEntry(text: string): ParseResult {
  const match = FRONTMATTER.exec(text)
  if (match === null) return { ok: false, error: '缺少 frontmatter' }
  let data: unknown
  try {
    data = parse(match[1]!)
  } catch (error) {
    return { ok: false, error: `frontmatter 不是合法 YAML：${(error as Error).message}` }
  }
  if (!isRecord(data)) return { ok: false, error: 'frontmatter 不是键值表' }
  const { name, description, metadata, ...extra } = data
  if (typeof name !== 'string' || name.length === 0) return { ok: false, error: '缺少 name' }
  if (typeof description !== 'string' || description.length === 0) return { ok: false, error: '缺少 description' }
  if (!isRecord(metadata)) return { ok: false, error: '缺少 metadata' }
  const { type, anchors, origin, originSessionId, modified, pending, ...extraMetadata } = metadata
  if (!isMemoryType(type)) return { ok: false, error: `metadata.type 必须是 ${MEMORY_TYPES.join(' / ')}` }
  const entry: MemoryEntry = {
    name,
    description,
    type,
    body: text.slice(match[0].length).replace(/^\r?\n/, '').trimEnd(),
    anchors: Array.isArray(anchors) ? anchors.filter((item): item is string => typeof item === 'string') : [],
    extra,
    extraMetadata,
  }
  if (isRecord(origin) && origin.tool === 'dsh-cmmr') entry.origin = origin as unknown as Origin
  else if (origin !== undefined) entry.extraMetadata.origin = origin
  if (typeof originSessionId === 'string') entry.originSessionId = originSessionId
  if (typeof modified === 'string') entry.modified = modified
  else if (modified instanceof Date) entry.modified = modified.toISOString()
  if (isRecord(pending) && typeof pending.title === 'string' && typeof pending.hook === 'string') {
    entry.pending = { title: pending.title, hook: pending.hook }
  }
  return { ok: true, entry }
}

export function serializeEntry(entry: MemoryEntry): string {
  const metadata: Record<string, unknown> = { node_type: 'memory', ...entry.extraMetadata, type: entry.type }
  if (entry.originSessionId !== undefined) metadata.originSessionId = entry.originSessionId
  if (entry.modified !== undefined) metadata.modified = entry.modified
  if (entry.anchors.length > 0) metadata.anchors = entry.anchors
  if (entry.origin !== undefined) metadata.origin = entry.origin
  if (entry.pending !== undefined) metadata.pending = entry.pending
  const frontmatter = stringify(
    { name: entry.name, description: entry.description, ...entry.extra, metadata },
    { lineWidth: 0 },
  )
  return `---\n${frontmatter}---\n\n${entry.body.trim()}\n`
}
