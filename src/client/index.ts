// client 半：在插件页的 bundle 配置位置注册本插件的配置表单。
// 编辑的字段都是 volatile：保存后 loader 原地换值，不再重挂插件。

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import { CmmrSettings } from './Settings.tsx'
import { en, NS, zh, type CmmrLocaleKey } from './locales.ts'
import { CmmrSettingsForm, type CmmrConfig } from './settings.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'settings.cmmr': CmmrLocaleKey
  }
}

export const inject = ['slots', 'locale', 'configForms']

/** Loader entry id of the host row whose volatile config this page edits. */
const SETTINGS_NAMESPACE = 'cmmr'

/** Register the bundle configuration page while its client half is mounted. */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'cmmr: settings dictionary')
  const form = new CmmrSettingsForm(ctx.configForms.get<CmmrConfig>(SETTINGS_NAMESPACE))
  ctx.effect(() => () => { form.dispose() }, 'cmmr: settings form')
  ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config',
    key: '@smalltailqwq/dsh-cmmr',
    locale: NS,
    inject: () => form.inject(),
  }, CmmrSettings))
}
