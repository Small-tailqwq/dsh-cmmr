import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach } from 'vitest'
import type { GateContext, SaveInput } from '../src/gates.ts'
import { MemoryStore } from '../src/store.ts'

const created: string[] = []

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true })
})

export function tempDir(prefix = 'cmmr-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  created.push(dir)
  return dir
}

export function writeFile(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text, 'utf8')
}

export const USER_SAID = '记住：装 profile 一律用 pnpm 10.33.2，不要用 pnpm 11'

export function feedbackInput(overrides: Partial<SaveInput> = {}): SaveInput {
  return {
    name: 'profile-install-pnpm10',
    title: 'Profile 安装用 pnpm 10',
    hook: '装 desktop profile 用 npx pnpm@10.33.2 install',
    description: 'Desktop profile 的依赖安装固定用 pnpm 10.33.2',
    type: 'feedback',
    body: '装 desktop profile 用 `npx pnpm@10.33.2 install`。\n\n**Why:** pnpm 11 会要求清空 node_modules。\n\n**How to apply:** 任何 profile 安装命令都带上版本号。',
    trigger: 'user_request',
    user_quote: USER_SAID,
    ...overrides,
  }
}

export function gate(overrides: Partial<GateContext> = {}): GateContext {
  const root = tempDir('cmmr-repo-')
  return {
    store: new MemoryStore(join(tempDir('cmmr-mem-'), 'memory')),
    checkoutRoot: root,
    userTexts: [USER_SAID],
    toolTexts: [],
    model: 'deepseek/deepseek-reasoner',
    sessionId: 'session-1',
    writeMode: 'direct',
    trustedModels: [],
    maxVerbatimChars: 80,
    now: new Date('2026-11-12T08:00:00.000Z'),
    ...overrides,
  }
}
