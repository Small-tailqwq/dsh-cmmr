// 配置页文案（命名空间 `settings.cmmr`）。

export const NS = 'settings.cmmr'

export const zh = {
  writeMode: '写入方式',
  writeModeHint: '「先进待审」时所有写入进入待审目录，批准后才生效。',
  direct: '直接生效',
  review: '先进待审',
  maxIndexLines: '索引行数上限',
  maxIndexLinesHint: '一次注入会话的 MEMORY.md 行数。',
  trustedModels: '信任的模型',
  trustedModelsHint: '每行一个模型名，支持通配符 *；留空关闭信任分级。',
  maxVerbatimChars: '原文搬运阈值',
  maxVerbatimCharsHint: '正文与工具输出逐字重合到这个长度就拒绝，0 关闭。',
  guard: '记忆目录守卫',
  guardHint: '禁止绕过记忆工具直接改记忆目录，禁止读取待审和插件私有数据。',
  overridden: '已覆盖',
  reset: '恢复默认',
  invalidInteger: '请输入不小于 {min} 的整数',
  unavailable: '当前部署没有提供这个插件的配置。',
  readOnly: '配置文件只读，无法保存。',
  saveFailed: '保存没有生效，请重试。',
  save: '保存',
  saving: '保存中…',
} as const

export const en: Record<keyof typeof zh, string> = {
  writeMode: 'Write mode',
  writeModeHint: 'In review mode every write goes to the pending directory and takes effect only after approval.',
  direct: 'Apply directly',
  review: 'Review first',
  maxIndexLines: 'Index line cap',
  maxIndexLinesHint: 'The number of MEMORY.md lines injected into a session at once.',
  trustedModels: 'Trusted models',
  trustedModelsHint: 'One model name per line; * is a wildcard. Leave empty to disable trust grading.',
  maxVerbatimChars: 'Verbatim threshold',
  maxVerbatimCharsHint: 'Reject a body that copies this many characters verbatim from tool output; 0 disables the check.',
  guard: 'Memory directory guard',
  guardHint: 'Blocks edits that bypass the memory tools and reads of pending or private data.',
  overridden: 'Overridden',
  reset: 'Reset',
  invalidInteger: 'Enter an integer of at least {min}',
  unavailable: 'This deployment does not serve configuration for this plugin.',
  readOnly: 'The configuration file is read-only.',
  saveFailed: 'The save did not take effect. Try again.',
  save: 'Save',
  saving: 'Saving…',
}

export type CmmrLocaleKey = keyof typeof zh
