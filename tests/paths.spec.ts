import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { classifyMemoryPath, locateMemory, locateProject, normalizeRoot, projectKey } from '../src/paths.ts'
import { tempDir } from './helpers.ts'

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'ignore' })
}

describe('projectKey', () => {
  it('matches the directory names Claude Code creates', () => {
    expect(projectKey('D:\\code\\repo')).toBe('D--code-repo')
    expect(projectKey('C:\\Users\\username\\Documents\\code\\my-plugin'))
      .toBe('C--Users-username-Documents-code-my-plugin')
    expect(projectKey('C:\\Users\\user_name\\code\\repo\\.claude\\worktrees\\modest-dubinsky-3dd478'))
      .toBe('C--Users-user-name-code-repo--claude-worktrees-modest-dubinsky-3dd478')
  })

  it('replaces every non-alphanumeric character, CJK included, with one dash', () => {
    // 实测：Claude Code 2.1.304 在 `…\cmmr-probe\中文 路径_测试.x` 下得到 `…-cmmr-probe----------x`。
    expect(projectKey('cmmr-probe\\中文 路径_测试.x')).toBe('cmmr-probe----------x')
    expect(projectKey('/home/用户/my.repo')).toBe('-home----my-repo')
  })
})

describe('normalizeRoot', () => {
  it('uppercases the drive letter and drops a trailing separator', () => {
    expect(normalizeRoot('d:\\code\\repo\\')).toBe('D:\\code\\repo')
    expect(normalizeRoot('/home/me/repo/')).toBe('/home/me/repo')
  })
})

describe('locateProject', () => {
  it('uses the cwd itself outside a git repository', () => {
    const dir = tempDir()
    const location = locateProject(dir)
    expect(location.memoryRoot).toBe(normalizeRoot(dir))
    expect(location.checkoutRoot).toBe(normalizeRoot(dir))
  })

  it('maps a repository subdirectory to the repository root', () => {
    const repo = tempDir()
    git(repo, 'init', '-q')
    const deep = join(repo, '子目录', 'deep')
    mkdirSync(deep, { recursive: true })
    expect(locateProject(deep).memoryRoot).toBe(normalizeRoot(repo))
  })

  it('maps a worktree to the main repository, keeping its own checkout root', () => {
    const base = tempDir()
    const repo = join(base, 'repo')
    mkdirSync(repo)
    git(repo, 'init', '-q')
    git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init')
    const worktree = join(base, 'wt-工作树')
    git(repo, 'worktree', 'add', '-q', worktree, '-b', 'wt')
    const location = locateProject(join(worktree))
    expect(location.memoryRoot).toBe(normalizeRoot(repo))
    expect(location.checkoutRoot).toBe(normalizeRoot(worktree))
  })
})

describe('locateMemory', () => {
  it('places the memory directory under <claudeHome>/projects/<key>/memory', () => {
    const dir = tempDir()
    const home = tempDir()
    const location = locateMemory(dir, home)
    expect(location?.memoryDir).toBe(join(home, 'projects', projectKey(normalizeRoot(dir)), 'memory'))
  })

  it('truncates a key over 200 characters and appends the path hash, as Claude Code does', () => {
    // 203 字符的路径：截断规则与哈希算法已对照 Claude Code 2.1.304 实测目录名验证。
    const path = `C:\\Users\\username\\AppData\\Local\\Temp\\kl\\${'a'.repeat(80)}\\${'b'.repeat(80)}\\c`
    const key = projectKey(path)
    expect(key).toBe(`${path.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 200)}-sxl41r`)
    expect(key.length).toBe(207)
  })
})

describe('classifyMemoryPath', () => {
  const home = 'C:\\Users\\me\\.claude'
  const memory = `${home}\\projects\\D--code-repo\\memory`

  it('recognizes each area of a memory directory', () => {
    expect(classifyMemoryPath(home, `${memory}\\MEMORY.md`)).toBe('index')
    expect(classifyMemoryPath(home, `${memory}\\some-fact.md`)).toBe('entry')
    expect(classifyMemoryPath(home, `${memory}\\inbox\\some-fact.md`)).toBe('inbox')
    expect(classifyMemoryPath(home, `${memory}\\.cmmr\\tombstones.jsonl`)).toBe('private')
    expect(classifyMemoryPath(home, 'c:/users/me/.claude/projects/D--code-repo/memory/inbox/x.md')).toBe('inbox')
    expect(classifyMemoryPath(home, memory)).toBe('root')
    expect(classifyMemoryPath(home, `${home}\\projects\\D--code-repo`)).toBe('container')
    expect(classifyMemoryPath(home, `${home}\\projects`)).toBe('container')
    expect(classifyMemoryPath(home, home)).toBe('container')
  })

  it('leaves everything else alone', () => {
    expect(classifyMemoryPath(home, `${home}\\projects\\D--code-repo\\session.jsonl`)).toBe('none')
    expect(classifyMemoryPath(home, 'D:\\code\\repo\\memory\\x.md')).toBe('none')
  })
})
