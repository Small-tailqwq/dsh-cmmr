import type { CommandResult } from '@deepseek-ai/dsh-commands'
import { serializeEntry } from './entry.ts'
import { similarity, SIMILARITY_THRESHOLD } from './gates.ts'
import { MemoryStore } from './store.ts'

const USAGE = [
  '/memory inbox',
  '/memory show <名称或 inbox/名称>',
  '/memory approve <待审名称>',
  '/memory reject <待审名称>',
  '/memory duplicates',
  '/memory merge <来源或 inbox/来源> <保留项> [--preview]',
].join('\n')

function inbox(store: MemoryStore): string {
  const rows = store.namesIn('inbox').map(name => {
    const entry = store.readInbox(name)
    const label = entry?.pending?.title ?? '缺少待审信息'
    const update = store.read(name) ? '（更新同名记忆）' : ''
    return `inbox/${name}  ${label}${update}`
  })
  return rows.length ? [`待审记忆（${rows.length}）`, ...rows].join('\n') : '没有待审记忆。'
}

function duplicates(store: MemoryStore): string {
  const entries = store.snapshotIndex().valid.map(({ line, entry }) => ({
    id: line.file.slice(0, -3), entry,
  }))
  for (const name of store.namesIn('inbox')) {
    const entry = store.readInbox(name)
    if (entry) entries.push({ id: `inbox/${name}`, entry })
  }
  const pairs: string[] = []
  for (const [i, left] of entries.entries()) {
    for (let j = i + 1; j < entries.length; j++) {
      const right = entries[j]!
      if ((left.entry.body.trim().length > 0 && left.entry.body === right.entry.body)
        || left.entry.description === right.entry.description
        || similarity(left.entry.description, right.entry.description) >= SIMILARITY_THRESHOLD) {
        pairs.push(`${left.id} ↔ ${right.id}`)
      }
    }
  }
  return pairs.length ? [`疑似重复（${pairs.length} 对）`, ...pairs].join('\n') : '没有找到疑似重复的记忆。'
}

export async function memoryCommand(store: MemoryStore, rawInput: string, signal: AbortSignal): Promise<CommandResult> {
  const [action, first, second, option, ...rest] = rawInput.trim().split(/\s+/)
  const usageError = { kind: 'error', text: USAGE } as const
  const pending = first?.startsWith('inbox/') === true
  const name = pending ? first.slice('inbox/'.length) : first

  switch (action) {
    case '':
      return { kind: 'success', text: `${inbox(store)}\n\n${USAGE}` }
    case 'inbox':
      return first === undefined ? { kind: 'success', text: inbox(store) } : usageError
    case 'duplicates':
      return first === undefined ? { kind: 'success', text: duplicates(store) } : usageError
    case 'show': {
      if (!name || second !== undefined) return usageError
      const entry = pending ? store.readInbox(name) : store.read(name)
      return entry
        ? { kind: 'success', text: serializeEntry(entry) }
        : { kind: 'error', text: `找不到可读取的记忆：${first}。` }
    }
    case 'approve':
    case 'reject': {
      if (!name || second !== undefined) return usageError
      return store.withWriteLock<CommandResult>(() => {
        if (action === 'reject') {
          return store.discardInbox(name)
            ? { kind: 'success', text: `已拒绝 ${name}。` }
            : { kind: 'error', text: `没有可拒绝的待审记忆：${name}。` }
        }
        return store.promote(name)
          ? { kind: 'success', text: `已批准 ${name}，索引已更新。` }
          : { kind: 'error', text: `没有可批准的待审记忆：${name}。` }
      }, signal)
    }
    case 'merge': {
      if (!name || !second || (option !== undefined && option !== '--preview') || rest.length) return usageError
      const preview = option === '--preview'
      const merge = () => store.merge(name, second, { fromInbox: pending, preview })
      const entry = preview ? merge() : await store.withWriteLock(merge, signal)
      const text = preview
        ? `合并预览（保留 ${second}）\n\n${serializeEntry(entry)}`
        : `已将 ${first} 合并到 ${second}，来源文件已归档。`
      return { kind: 'success', text }
    }
    default:
      return usageError
  }
}
