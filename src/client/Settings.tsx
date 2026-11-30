// bundle 页面的配置表单：字段全部是可热更新的 volatile 配置，保存后下一步请求生效。

import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { useId, type ReactNode } from 'react'
import { Checkbox, SegmentedControl, SettingsForm, SettingsValueField, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { NS } from './locales.ts'
import type { CmmrSettingsInjected } from './settings.ts'

export type CmmrSettingsProps = PropsRuntime<'plugins.bundle.config'>
  & PropsLocale<typeof NS>
  & InjectFace<CmmrSettingsInjected>

// 表单在页面里占满可用宽度；控件沿用 primitives 的 token，不引入另一套视觉。
const styles = {
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
    maxWidth: '560px',
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    minHeight: '24px',
  },
  label: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '13px',
    color: 'var(--dsw-alias-label-primary)',
  },
  badges: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    marginInlineStart: 'auto',
  },
  reset: {
    border: 0,
    background: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '12px',
    color: 'var(--dsw-alias-label-tertiary)',
    cursor: 'pointer',
  },
  textarea: {
    border: '0.5px solid var(--dsw-alias-border-l4)',
    borderRadius: 'var(--dsw-radius-md)',
    background: 'var(--dsw-alias-bg-base)',
    color: 'var(--dsw-alias-label-primary)',
    padding: '6px 8px',
    font: 'inherit',
    resize: 'vertical',
  },
  hint: {
    margin: 0,
    fontSize: '12px',
    lineHeight: '18px',
    color: 'var(--dsw-alias-label-tertiary)',
  },
} as const

interface OverriddenBadgesProps {
  overridden: boolean
  disabled: boolean
  onReset: () => void
  overriddenLabel: string
  resetLabel: string
}

/** The overridden badge and reset control shared by every field. */
function OverriddenBadges({ overridden, disabled, onReset, overriddenLabel, resetLabel }: OverriddenBadgesProps): ReactNode {
  return overridden
    ? (
      <span style={styles.badges}>
        <Tag tone="neutral">{overriddenLabel}</Tag>
        <button type="button" style={styles.reset} disabled={disabled} onClick={onReset}>{resetLabel}</button>
      </span>
    )
    : null
}

interface FieldLabelProps extends OverriddenBadgesProps {
  id?: string
  label: string
}

/** Label plus the overridden badge and reset control for non-primitive fields. */
function FieldLabel({ id, label, ...badges }: FieldLabelProps): ReactNode {
  return (
    <div style={styles.head}>
      <label {...id === undefined ? {} : { htmlFor: id }} style={styles.label}>{label}</label>
      <OverriddenBadges {...badges} />
    </div>
  )
}

/** Render the bundle configuration form on the Plugins page. */
export function CmmrSettings(props: CmmrSettingsProps): ReactNode {
  const { t, edit, resetField, save, discard, useSettings } = props
  const state = useSettings(value => value)
  const modeId = useId()
  const indexId = useId()
  const modelsId = useId()
  const verbatimId = useId()
  const disabled = !state.writable || state.saving
  const labels = {
    unavailable: t('unavailable'),
    readOnly: t('readOnly'),
    saveFailed: t('saveFailed'),
    save: t('save'),
    saving: t('saving'),
  }
  return (
    <SettingsForm labels={labels} state={state} onSave={save} onDiscard={discard}>
      <div style={styles.form}>
        <div style={styles.field}>
          <FieldLabel
            label={t('writeMode')}
            overridden={state.writeMode.overridden}
            disabled={disabled}
            onReset={() => { resetField('writeMode') }}
            overriddenLabel={t('overridden')}
            resetLabel={t('reset')}
          />
          <SegmentedControl
            id={modeId}
            value={state.writeMode.text as 'direct' | 'review'}
            options={[
              { value: 'direct', label: t('direct') },
              { value: 'review', label: t('review') },
            ]}
            onChange={(next) => { edit('writeMode', next) }}
            label={t('writeMode')}
            disabled={disabled}
          />
          <p style={styles.hint}>{t('writeModeHint')}</p>
        </div>

        <SettingsValueField
          id={indexId}
          label={t('maxIndexLines')}
          hint={t('maxIndexLinesHint')}
          text={state.maxIndexLines.text}
          overridden={state.maxIndexLines.overridden}
          invalid={state.maxIndexLines.invalid}
          overriddenLabel={t('overridden')}
          resetLabel={t('reset')}
          invalidLabel={t('invalidInteger', { min: '1' })}
          disabled={disabled}
          numeric
          onEdit={(text) => { edit('maxIndexLines', text) }}
          onReset={() => { resetField('maxIndexLines') }}
        />

        <div style={styles.field}>
          <FieldLabel
            id={modelsId}
            label={t('trustedModels')}
            overridden={state.trustedModels.overridden}
            disabled={disabled}
            onReset={() => { resetField('trustedModels') }}
            overriddenLabel={t('overridden')}
            resetLabel={t('reset')}
          />
          <textarea
            id={modelsId}
            style={styles.textarea}
            rows={3}
            value={state.trustedModels.text}
            disabled={disabled}
            onChange={(event) => { edit('trustedModels', event.currentTarget.value) }}
          />
          <p style={styles.hint}>{t('trustedModelsHint')}</p>
        </div>

        <SettingsValueField
          id={verbatimId}
          label={t('maxVerbatimChars')}
          hint={t('maxVerbatimCharsHint')}
          text={state.maxVerbatimChars.text}
          overridden={state.maxVerbatimChars.overridden}
          invalid={state.maxVerbatimChars.invalid}
          overriddenLabel={t('overridden')}
          resetLabel={t('reset')}
          invalidLabel={t('invalidInteger', { min: '0' })}
          disabled={disabled}
          numeric
          onEdit={(text) => { edit('maxVerbatimChars', text) }}
          onReset={() => { resetField('maxVerbatimChars') }}
        />

        <div style={styles.field}>
          <div style={styles.head}>
            <Checkbox
              checked={state.guard.text === 'true'}
              onChange={(next) => { edit('guard', String(next)) }}
              label={t('guard')}
              disabled={disabled}
            />
            <OverriddenBadges
              overridden={state.guard.overridden}
              disabled={disabled}
              onReset={() => { resetField('guard') }}
              overriddenLabel={t('overridden')}
              resetLabel={t('reset')}
            />
          </div>
          <p style={styles.hint}>{t('guardHint')}</p>
        </div>
      </div>
    </SettingsForm>
  )
}
