// dsh-cmmr：与 Claude Code 共用记忆文件的记忆插件（host 平面，全局一份）。
//
// 1. 规则段：系统提示词里的全局 section，写明什么时候写、什么不记。
// 2. 索引注入：`agent/pre-step` 上把 MEMORY.md 的合法行作为持久基线消息送进会话；之后每步对账，
//    索引变了只发差异。模型可见状态全部从会话日志里的消息来源重建——压缩把基线带走后，下一步自动重发。
// 3. 写入：`memory_save` / `memory_delete` 两个工具，校验全在 `./gates.ts`。
// 4. 守卫：禁止用 write / edit 直接改记忆目录，禁止 read 读 inbox 与插件私有目录。

import type { Context } from '@deepseek-ai/cordis'
import type { Volatile } from '@deepseek-ai/cosmokit'
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type UserMessage } from '@deepseek-ai/dsh-llm'
import { SessionSeq, type Session } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { defineTool, type ToolExecution } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-working-directory'
import z from '@deepseek-ai/schemastery'
import { isAbsolute, resolve } from 'node:path'
import { MAX_ANCHORS } from './anchors.ts'
import { memoryCommand } from './command.ts'
import { MEMORY_TYPES, TRIGGERS } from './entry.ts'
import { evaluateSave, quoteIsFromUser, type GateContext, type WriteMode } from './gates.ts'
import { classifyMemoryPath, defaultClaudeHome, locateMemory, type MemoryLocation } from './paths.ts'
import {
  buildIndexState,
  diffIndex,
  renderBaseline,
  renderDelta,
  RULES_ORDER,
  RULES_SECTION,
  RULES_TEXT,
  type IndexState,
} from './render.ts'
import { MemoryStore } from './store.ts'

export * from './anchors.ts'
export * from './entry.ts'
export * from './gates.ts'
export * from './paths.ts'
export * from './render.ts'
export * from './store.ts'

export const name = 'cmmr'

export const inject = ['agents', 'systemPrompt', 'tools', 'workingDirectory']

export const SOURCE_KIND = 'cmmr-memory'

// 索引消息的来源：基线带完整的可见行，差异只带变化。可见状态由这些来源按顺序折叠得到。
export interface CmmrSource {
  kind: 'cmmr-memory'
  form: 'instructions'
  baseline?: true
  identity: string
  set: Record<string, string>
  remove: string[]
}

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'cmmr-memory': CmmrSource
  }
}

export interface Config {
  // direct：通过闸门的写入直接生效；review：一律进 memory/inbox/，等人工审核后转正。
  writeMode?: WriteMode
  // 注入索引的行数上限。
  maxIndexLines?: number
  // 信任分级：非空时，不匹配的模型写入进 inbox（核实过原话的用户要求除外）。形如 `deepseek/deepseek-reasoner`，支持 `*`。
  trustedModels?: string[]
  // 正文与工具输出逐字重合到这个长度就拒绝；0 = 关闭。
  maxVerbatimChars?: number
  // 守卫：禁止绕过工具直接改记忆目录、禁止读 inbox。
  guard?: boolean
  // 系统提示词里的规则段；空串 = 不注册。
  rules?: string
  // Claude Code 的配置目录；缺省取 $CLAUDE_CONFIG_DIR 或 ~/.claude。
  claudeHome?: string
}

// 设置页能实时改的字段是 volatile 引用：配置热更新只换引用里的值，下一步请求就用新值。
// rules 与 claudeHome 改动要重新注册规则段或重新定位目录，仍由 Cordis 配置文件触发重挂。
export interface ResolvedConfig {
  readonly writeMode: Volatile<WriteMode>
  readonly maxIndexLines: Volatile<number>
  readonly trustedModels: Volatile<string[]>
  readonly maxVerbatimChars: Volatile<number>
  readonly guard: Volatile<boolean>
  readonly rules: string
  readonly claudeHome: string | undefined
}

export const Config: z<Config, ResolvedConfig> = z.object({
  writeMode: z.union([z.const('direct' as const), z.const('review' as const)]).default('direct').volatile(),
  maxIndexLines: z.number().default(200).volatile(),
  trustedModels: z.array(z.string()).default([]).volatile(),
  maxVerbatimChars: z.number().default(80).volatile(),
  guard: z.boolean().default(true).volatile(),
  rules: z.string().default(RULES_TEXT),
  claudeHome: z.string(),
})

export interface VisibleIndex {
  identity: string
  lines: Record<string, string>
}

// 把会话里按顺序出现的索引消息折叠成「模型现在看到的索引」。
export function foldVisible(sources: readonly CmmrSource[]): VisibleIndex | undefined {
  let visible: VisibleIndex | undefined
  for (const source of sources) {
    if (source.baseline === true) {
      visible = { identity: source.identity, lines: { ...source.set } }
      continue
    }
    if (visible === undefined || visible.identity !== source.identity) continue
    for (const file of source.remove) delete visible.lines[file]
    Object.assign(visible.lines, source.set)
  }
  return visible
}

export interface Injection {
  text: string
  source: CmmrSource
}

// 这一步要不要发索引消息：没有可见基线（首次请求、压缩之后）或目录变了 → 发完整基线；否则只发差异。
export function planInjection(
  visible: VisibleIndex | undefined,
  desired: IndexState,
  memoryDir: string,
): Injection | undefined {
  if (visible === undefined || visible.identity !== desired.identity) {
    return {
      text: renderBaseline(memoryDir, desired),
      source: {
        kind: SOURCE_KIND,
        form: 'instructions',
        baseline: true,
        identity: desired.identity,
        set: desired.lines,
        remove: [],
      },
    }
  }
  const delta = diffIndex(visible.lines, desired.lines)
  if (delta === undefined) return undefined
  return {
    text: renderDelta(delta),
    source: { kind: SOURCE_KIND, form: 'instructions', identity: desired.identity, ...delta },
  }
}

function isCmmrSource(source: { kind: string }): source is CmmrSource {
  return source.kind === SOURCE_KIND
}

function textOf(content: readonly { type: string; text?: string }[]): string {
  return content.flatMap(block => (block.type === 'text' && typeof block.text === 'string' ? [block.text] : [])).join('\n')
}

// 工具输出只看最近这么多条、每条最多这么长：逐字重合检测不需要整个会话。
const MAX_TOOL_TEXTS = 300
const MAX_TOOL_TEXT_CHARS = 200_000

interface SessionTexts {
  userTexts: string[]
  toolTexts: string[]
}

function collectSessionTexts(session: Session): SessionTexts {
  const userTexts: string[] = []
  const toolTexts: string[] = []
  for (let seq = 0; seq < session.seq; seq += 1) {
    const event = session.eventAt(SessionSeq(seq))
    if (event === undefined) continue
    if (event.type === 'user/message') {
      // 只认用户亲手发的消息：插件注入的上下文（包括本插件的索引）不算用户原话。
      if (event.data.source.kind === 'user') userTexts.push(textOf(event.data.content))
    } else if (event.type === 'tool/result') {
      const text = textOf(event.data.message.content)
      if (text.length > 0) toolTexts.push(text.slice(0, MAX_TOOL_TEXT_CHARS))
    }
  }
  return { userTexts, toolTexts: toolTexts.slice(-MAX_TOOL_TEXTS) }
}

const FILE_TOOLS = new Set(['read', 'write', 'edit'])
// 递归搜索类工具：路径参数叫 path，搜到的内容直接进上下文。
const SEARCH_TOOLS = new Set(['grep'])

export function apply(ctx: Context, config: ResolvedConfig): void {
  const rules = config.rules ?? RULES_TEXT
  const claudeHome = config.claudeHome !== undefined && config.claudeHome.length > 0
    ? config.claudeHome
    : defaultClaudeHome()

  // 本插件的配置页由 client 半侧提供，不做设置服务里的自动生成页。
  ctx.inject(['settings'], child => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber), 'cmmr: settings presentation')
  })

  // 每个会话最近一步用的模型：工具执行时拿不到模型选择，从 pre-step 记下来。
  const models = new WeakMap<Session, string>()

  if (rules.length > 0) {
    ctx.effect(
      () => ctx.systemPrompt.section({ name: RULES_SECTION, order: RULES_ORDER, text: rules, interpolate: false }),
      'cmmr: rules section',
    )
  }

  const locate = async (agent: Agent, signal?: AbortSignal): Promise<MemoryLocation> => {
    const cwd = await ctx.workingDirectory.ensure(agent, signal)
    return locateMemory(cwd, claudeHome)
  }

  ctx.inject(['commands'], commandCtx => {
    commandCtx.commands.register({
      name: 'memory',
      description: '审核项目记忆、查看和合并重复条目',
      input: { hint: 'inbox | show | approve | reject | duplicates | merge' },
      handler: async ({ agent, rawInput, signal }) => {
        const location = await locate(agent, signal)
        signal.throwIfAborted()
        try {
          return await memoryCommand(new MemoryStore(location.memoryDir), rawInput, signal)
        } catch (error) {
          signal.throwIfAborted()
          if (!(error instanceof Error)) throw error
          return { kind: 'error', text: error.message }
        }
      },
    })
  })

  const visibleSources = (agent: Agent, claimed: readonly UserMessage[]): CmmrSource[] => {
    const sources: CmmrSource[] = []
    for (const seq of agent.session.surface.nodes) {
      const event = agent.session.eventAt(seq)
      if (event?.type === 'user/message' && isCmmrSource(event.data.source)) sources.push(event.data.source)
    }
    for (const message of claimed) {
      if (isCmmrSource(message.source)) sources.push(message.source)
    }
    return sources
  }

  ctx.on('agent/pre-step', async (
    { agent, messages, step, signal, modelSelection },
    next,
  ): Promise<PreStepDecision> => {
    const decision = await next()
    models.set(agent.session, `${modelSelection.provider}/${modelSelection.model}`)
    if (decision.kind === 'reject' || signal.aborted) return decision
    // 第一步没有任何消息 = 这一轮不发请求；后续步骤是工具续跑，照常对账。
    if (step === 1 && decision.messages.length === 0) return decision
    let injection: Injection | undefined
    try {
      const location = await locate(agent, signal)
      const store = new MemoryStore(location.memoryDir)
      const maxIndexLines = config.maxIndexLines.get()
      const desired = buildIndexState(store.snapshotIndex(), {
        identity: `${location.memoryDir}|${maxIndexLines}`,
        checkoutRoot: location.checkoutRoot,
        maxIndexLines,
      })
      injection = planInjection(foldVisible(visibleSources(agent, decision.messages)), desired, location.memoryDir)
    } catch (error) {
      // 记忆读不出来不该挡住请求：这一步不注入，下一步再试。
      ctx.logger.warn('cmmr: memory index unavailable: %o', error)
      return decision
    }
    if (injection === undefined) return decision
    const message = createUserMessage({
      content: [{ type: 'text', text: injection.text }],
      source: injection.source,
    })
    // 紧跟本步认领的消息之后：用户输入在前，驱动追加的运行时上下文在后。
    const lastClaimed = decision.messages.findLastIndex(item => messages.includes(item))
    return { ...decision, messages: decision.messages.toSpliced(lastClaimed + 1, 0, message) }
  })

  const gateContext = async (exec: ToolExecution): Promise<GateContext & { location: MemoryLocation }> => {
    if (exec.agent === undefined) throw new Error('记忆工具只能在会话里调用。')
    const location = await locate(exec.agent, exec.signal)
    const session = exec.agent.session
    const model = models.get(session)
    return {
      location,
      store: new MemoryStore(location.memoryDir),
      checkoutRoot: location.checkoutRoot,
      ...collectSessionTexts(session),
      ...model !== undefined ? { model } : {},
      sessionId: String(session.id),
      writeMode: config.writeMode.get(),
      trustedModels: config.trustedModels.get(),
      maxVerbatimChars: config.maxVerbatimChars.get(),
    }
  }

  ctx.tools.register(defineTool({
    name: 'memory_save',
    description: [
      '把一条事实写进项目记忆（与 Claude Code 共用）。只在三种情况下调用：用户明确要求记住；用户纠正了你的做法；',
      '确认了一条从仓库里推不出来的项目约束。不记代码结构、git 历史、修复过程、AGENTS.md 已有内容、一次性任务状态、未验证的假设。',
      '同名即更新。写入会被代码校验，被拒绝时照着理由改，不要绕过。',
    ].join(''),
    parameters: {
      name: { type: 'string', required: true, description: '小写 kebab-case 的短名，也是文件名；更新已有记忆时用原名。' },
      title: { type: 'string', required: true, description: '索引里显示的标题，一行。' },
      hook: { type: 'string', required: true, description: '索引里的一句话提要：看到它就能判断要不要读正文。' },
      description: { type: 'string', required: true, description: '一行摘要，写进 frontmatter。' },
      type: { type: 'string', required: true, enum: [...MEMORY_TYPES], description: 'user 用户是谁 | feedback 用户对做法的纠正与确认 | project 仓库里推不出来的约束 | reference 外部资源指针。' },
      body: { type: 'string', required: true, description: '正文，只写一个事实。feedback / project 类必须含 **Why:** 和 **How to apply:** 两段。日期写绝对日期。' },
      trigger: { type: 'string', required: true, enum: [...TRIGGERS], description: '为什么现在写：user_request 用户要求记住 | user_correction 用户纠正做法 | project_constraint 确认了项目约束。' },
      user_quote: { type: 'string', description: '用户的原话，逐字引用，会与本会话的用户消息比对。user_request / user_correction 必填。' },
      evidence: { type: 'string', description: '这条事实是怎么确认的。project_constraint 必填。' },
      anchors: {
        type: 'array',
        description: `这条记忆依赖的仓库事实，最多 ${MAX_ANCHORS} 个：\`相对路径\` 或 \`相对路径#文件里的字面串\`。写入时必须存在；之后失效会被标成可能过时。`,
        items: { type: 'string' },
      },
      override_tombstone: { type: 'boolean', description: '仅当用户明确要求重新记录一条曾因错误被删除的记忆时设为 true，并带 user_quote。' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const context = await gateContext(exec)
      return context.store.withWriteLock(() => {
        const decision = evaluateSave(args, context)
        if (!decision.ok) {
          throw new Error(`记忆未写入：\n${decision.errors.map(error => `- ${error}`).join('\n')}`)
        }
        if (decision.target === 'inbox') {
          context.store.saveInbox(decision.entry, decision.index)
          return `已提交待审（${decision.inboxReason}）：${decision.entry.name}。它在审核通过前不生效、不进索引，这次会话里不要把它当作已记住的事实。`
        }
        context.store.saveActive(decision.entry, decision.index)
        return `${decision.updated ? '已更新' : '已写入'}记忆 ${context.store.entryPath(decision.entry.name)}，索引已同步。`
      }, exec.signal)
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_delete',
    description: '删除一条项目记忆并同步索引。发现记忆与当前证据冲突、已过时或重复时使用。原因是内容错误时会留下墓碑，防止同样的错误被重新记回去。',
    parameters: {
      name: { type: 'string', required: true, description: '要删除的记忆名（文件名去掉 .md）。' },
      reason: { type: 'string', required: true, enum: ['wrong', 'outdated', 'duplicate', 'user_request'], description: 'wrong 内容本身是错的 | outdated 曾经正确、现在过时 | duplicate 与另一条重复 | user_request 用户要求删除。' },
      explanation: { type: 'string', required: true, description: '一句话说明：错在哪、被什么证据推翻、或与哪一条重复。' },
      user_quote: { type: 'string', description: '用户要求删除的原话；reason=user_request 必填。' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const context = await gateContext(exec)
      return context.store.withWriteLock(() => {
        const explanation = args.explanation.trim()
        if (explanation.length === 0) throw new Error('记忆未删除：explanation 不能为空。')
        if (args.reason === 'user_request' && !quoteIsFromUser(args.user_quote ?? '', context.userTexts)) {
          throw new Error('记忆未删除：reason=user_request 必须带 user_quote，且要能在本会话的用户消息里逐字找到。')
        }
        const removed = context.store.deleteActive(args.name.trim())
        if (removed === undefined) throw new Error(`记忆未删除：没有名为 ${args.name} 的生效记忆。`)
        if (args.reason === 'wrong') {
          context.store.addTombstone({
            name: args.name.trim(),
            title: removed.line?.title ?? args.name.trim(),
            description: removed.entry?.description ?? '',
            explanation,
            deletedAt: new Date().toISOString(),
            ...context.model !== undefined ? { model: context.model } : {},
            ...context.sessionId !== undefined ? { sessionId: context.sessionId } : {},
          })
          return `已删除记忆 ${args.name} 并留下墓碑：之后同名或内容高度相似的写入会被拒绝。`
        }
        return `已删除记忆 ${args.name}，索引已同步。`
      }, exec.signal)
    },
  }))

  ctx.effect(() => ctx.tools.guard((exec) => {
    if (!config.guard.get()) return undefined
    const search = SEARCH_TOOLS.has(exec.name)
    if ((!FILE_TOOLS.has(exec.name) && !search) || exec.agent === undefined) return undefined
    const args = exec.arguments
    if (typeof args !== 'object' || args === null) return undefined
    const raw = search ? ('path' in args ? args.path : undefined) : ('file_path' in args ? args.file_path : undefined)
    // 搜索不带 path 时搜的是工作区，与记忆目录无关。
    if (typeof raw !== 'string') return undefined
    let path = raw.trim()
    if (!isAbsolute(path)) {
      try {
        path = resolve(ctx.workingDirectory.get(exec.agent.session), path)
      } catch {
        return undefined
      }
    }
    const kind = classifyMemoryPath(claudeHome, path)
    if (kind === 'none') return undefined
    if (search) {
      // 只允许搜单个记忆文件或索引：搜目录会连同 inbox 和已删除的错误记忆一起搜出来。
      if (kind === 'entry' || kind === 'index') return undefined
      return '不能在记忆目录里递归搜索：结果会包含待审和已删除的记忆。请按索引用 read 读具体的记忆文件。'
    }
    if (kind === 'container') return undefined
    if (exec.name === 'read') {
      if (kind === 'inbox') return '待审记忆（inbox）还没通过审核，不能读取，也不能当作事实使用。'
      if (kind === 'private') return '这是记忆插件的内部数据，不能读取。'
      return undefined
    }
    return '记忆目录只能通过 memory_save / memory_delete 改动：它们负责校验内容并维护索引。'
  }), 'cmmr: memory directory guard')
}
