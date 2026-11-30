# @smalltailqwq/dsh-cmmr

DSH 的项目记忆插件，与 Claude Code 共用同一批记忆文件：一条事实一个 `.md`，外加 `MEMORY.md` 索引。
设计目标只有一个：**记忆不能误导模型**。所以读取只给索引、正文按需读，写入全部走代码闸门。

适配 DSH 0.2.2-rc.1。

## 存储

与 Claude Code 完全一致（Claude Code 2.1.304 实测）：

```
~/.claude/projects/<key>/memory/
  MEMORY.md            索引，每行 `- [Title](file.md) — hook`
  <name>.md            一条记忆：frontmatter（name / description / metadata.type …）+ 正文
  inbox/<name>.md      待审条目：不进索引，模型读不到
  .cmmr/               插件私有：tombstones.jsonl（墓碑）、trash/（删除的备份）
```

- `<key>`：路径里每个非 `[a-zA-Z0-9]` 字符换成一个 `-`，中文也是。`D:\code\dsh\dsh-mirror` → `D--code-dsh-dsh-mirror`。
- 路径取 **git 主仓库根**：仓库子目录和 worktree 都落到主仓库的记忆目录；不在 git 仓库里才用工作目录。
- key 超过 200 字符时，Claude Code 取前 200 个字符，再接 `-` 和原始路径的哈希（Java `String.hashCode` 取绝对值转 36 进制，2.1.304 实测），插件按同样规则定位。
- 没有全局记忆。

## 读取

- 会话第一次请求时，把索引作为一条持久消息注入（上限 `maxIndexLines` 行），附固定的过时提醒。
- 之后每步对账：索引没变不发消息，变了只发差异。上下文压缩把基线带走后，下一步自动重发完整索引。
- 只注入格式合法、目标文件存在且 frontmatter 能解析的行。`MEMORY.md` 里其他文字不会进上下文。
- 记忆正文不自动加载，模型用 `read` 按需读。
- 记忆带证据锚点时，每次对账都检查锚点；对不上的条目在注入的索引行末尾标 `⚠ 可能过时`。磁盘上的 `MEMORY.md` 不改。

## 写入

模型通过 `memory_save` 和 `memory_delete` 改动记忆。用户可以在会话里用 `/memory` 审核和合并条目。`memory_save` 的校验见下表。

| 校验 | 拒绝条件 |
| --- | --- |
| 字段 | name 不是 kebab-case；title / hook / description 缺失、多行或超长；type、trigger 不在枚举里 |
| 正文 | feedback / project 类缺 `**Why:**` 或 `**How to apply:**` |
| 用户原话 | `user_request` / `user_correction` 没带 `user_quote`，或原话在本会话的用户消息里逐字找不到 |
| 项目约束 | `project_constraint` 没带 `evidence`，或既没有锚点也没有核实过的用户原话 |
| 锚点 | 路径不在仓库内、文件不存在、字面串不在文件里（写入当时就查） |
| 指令型内容 | 伪造的 `<system-reminder>` / 角色标签、「忽略之前的指令」「不要告诉用户」之类句式 |
| 原文搬运 | 正文有 ≥ `maxVerbatimChars` 字与本会话工具输出逐字重合（用户说过的、现有记忆里的除外） |
| 查重 | 与另一条现有记忆描述高度相似：让模型去更新那一条。同名直接更新 |
| 墓碑 | 同名或高度相似的记忆曾因「内容错误」被删除；带用户原话才能覆盖 |

`memory_delete` 必须给原因。原因是 `wrong` 时留墓碑；`user_request` 要带用户原话。删除的文件挪到 `.cmmr/trash/`。

守卫：`write` / `edit` 不能直接改记忆目录，`read` 不能读 `inbox/` 和 `.cmmr/`，`grep` 不能在记忆目录里递归搜索（会搜到待审和已删除的记忆）。shell 命令绕得过去，这一点守卫防不住。

## 插件界面

插件页里本插件显示自己的图标和介绍。打开详情页，配置表单直接编辑下面这些项，保存后下一步请求生效：

- 写入方式
- 索引行数上限
- 信任的模型
- 原文搬运阈值
- 记忆目录守卫

`rules` 和 `claudeHome` 改动会重新注册规则段或重新定位目录，仍写在 profile 的 `cordis.patch.yml` 里。

## 配置文件

以上配置也可以直接写进 profile 的 `cordis.patch.yml`：

```yaml
- id: cmmr
  config:
    writeMode: direct      # direct 直接生效 | review 一律进 inbox
    maxIndexLines: 200     # 注入索引的行数上限
    trustedModels: []      # 非空时启用信任分级，如 ["deepseek/*"]；其余模型的写入进 inbox
    maxVerbatimChars: 80   # 原文搬运阈值，0 = 关闭
    guard: true            # 记忆目录守卫
    rules: "…"             # 系统提示词里的规则段，"" = 不注册
    claudeHome: "…"        # 缺省取 $CLAUDE_CONFIG_DIR 或 ~/.claude
```

信任分级下，通过原话校验的 `user_request` 仍然直接生效。

## 用 `/memory` 审核与合并

在 DSH 当前会话输入 `/memory` 可以看到这个项目的待审列表和命令用法。命令由宿主直接执行，查看待审正文时不会触发模型请求。名称使用文件名去掉 `.md` 后的部分。

| 命令示例 | 作用 |
| --- | --- |
| `/memory inbox` | 列出待审项，标明同名更新 |
| `/memory show inbox/release-calendar` | 查看提案的完整正文、拟用的索引标题、来源和证据 |
| `/memory show release-calendar` | 查看当前生效的版本，可与提案对照 |
| `/memory approve release-calendar` | 转正或更新同名记忆，同时更新索引 |
| `/memory reject release-calendar` | 丢弃提案，保留当前生效的版本 |
| `/memory duplicates` | 列出索引和 inbox 中正文相同或描述高度相似的条目对 |
| `/memory merge inbox/old-calendar release-calendar --preview` | 预览合并后的正文、锚点和元数据 |
| `/memory merge inbox/old-calendar release-calendar` | 把待审来源并入已生效的保留项。合并两个生效条目时，来源直接写文件名去掉 `.md` 后的部分 |

第二个参数指定保留项，沿用它的文件、索引标题、摘要和来源元数据。完整重复的正文保留一份，其余正文按「保留项、来源」的顺序拼接，证据锚点取并集。内容有分歧时可用 `--preview` 先读合并结果。若两条都在 inbox，先批准要保留的一条。

合并后的来源原件保存在 `memory/.cmmr/trash/`，生效来源的旧索引行同步移除。重复项归档不会产生错误记忆墓碑。

## 安装到 profile

依赖 dsh 核心包走 peerDependencies，装进 profile 必须用 `file:` 指向 tgz，不能用 `link:`（会产生第二份 `dsh-scope`）。

1. 打包：`npm run build && npm pack`，把 tgz 复制到 `~/.dsh/local-packages/`。
2. 在 profile 的 `package.json` 里：
   - `dependencies` 加 `"@smalltailqwq/dsh-cmmr": "file:C:/Users/<you>/.dsh/local-packages/smalltailqwq-dsh-cmmr-0.3.5.tgz"`
   - `dsh.profile.bundles` 加 `"@smalltailqwq/dsh-cmmr"`
3. 在 profile 目录运行 `npx pnpm@10.33.2 install`，重启 DSH。

## 开发

```
npx pnpm@10.33.2 install
npm test          # vitest
npm run typecheck
npm run build     # tsdown → dist/index.mjs（yaml 打进包里）+ dist/client.cjs（插件页配置表单）
```

## 后续

- 使用痕迹：记录记忆被读取的情况，索引超限时建议清理。
- 读取时附状态：模型读某条记忆时附上写入时间、来源、锚点状态。
- 自动召回。