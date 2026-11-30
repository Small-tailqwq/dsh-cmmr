// 配置页的字段模型：只编辑设置服务暴露的 volatile 字段。
// rules 与 claudeHome 改动会重挂插件，仍在 profile 的 cordis.patch.yml 里配置。

import {
  SettingsFormModel,
  type SettingsFieldSpec,
  type SettingsFieldState,
  type SettingsFormActions,
  type SettingsFormScope,
  type SettingsFormShell,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'

export interface CmmrConfig {
  writeMode: 'direct' | 'review'
  maxIndexLines: number
  trustedModels: string[]
  maxVerbatimChars: number
  guard: boolean
}

export interface CmmrSettingsState extends SettingsFormShell {
  writeMode: SettingsFieldState
  maxIndexLines: SettingsFieldState
  trustedModels: SettingsFieldState
  maxVerbatimChars: SettingsFieldState
  guard: SettingsFieldState
}

export interface CmmrSettingsInjected extends SettingsFormActions {
  hooks: { settings: SnapshotStore<CmmrSettingsState> }
}

const integerField = (field: string, min: number): SettingsFieldSpec => ({
  field,
  format: value => typeof value === 'number' ? String(value) : '',
  parse: (text) => {
    const trimmed = text.trim()
    if (trimmed === '') return { kind: 'clear' }
    const parsed = Number(trimmed)
    return Number.isInteger(parsed) && parsed >= min ? { kind: 'set', value: parsed } : undefined
  },
})

const booleanField = (field: string): SettingsFieldSpec => ({
  field,
  format: value => value === true ? 'true' : 'false',
  parse: text => text === 'true' || text === 'false' ? { kind: 'set', value: text === 'true' } : undefined,
})

const modeField: SettingsFieldSpec = {
  field: 'writeMode',
  format: value => value === 'review' ? 'review' : 'direct',
  parse: text => text === 'direct' || text === 'review' ? { kind: 'set', value: text } : undefined,
}

const modelsField: SettingsFieldSpec = {
  field: 'trustedModels',
  format: value => Array.isArray(value) ? value.join('\n') : '',
  parse: (text) => {
    const models = text.split(/[\n,]/).map(item => item.trim()).filter(item => item.length > 0)
    return models.length === 0 ? { kind: 'clear' } : { kind: 'set', value: models }
  },
}

/** Stages edits over the host entry's volatile config and writes them on save. */
export class CmmrSettingsForm {
  private readonly form: SettingsFormModel<CmmrConfig>
  private readonly state: SnapshotStore<CmmrSettingsState>

  constructor(scope: SettingsFormScope<CmmrConfig>) {
    this.form = new SettingsFormModel(scope, [
      modeField,
      integerField('maxIndexLines', 1),
      modelsField,
      integerField('maxVerbatimChars', 0),
      booleanField('guard'),
    ])
    this.state = this.form.bind(() => ({
      ...this.form.shell(),
      writeMode: this.form.field('writeMode'),
      maxIndexLines: this.form.field('maxIndexLines'),
      trustedModels: this.form.field('trustedModels'),
      maxVerbatimChars: this.form.field('maxVerbatimChars'),
      guard: this.form.field('guard'),
    }))
  }

  /** Registration face: the state observable and the shared edit/save actions. */
  inject(): CmmrSettingsInjected {
    return { hooks: { settings: this.state }, ...this.form.actions() }
  }

  dispose(): void {
    this.form.dispose()
  }
}
