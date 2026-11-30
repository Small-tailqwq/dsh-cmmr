window.__ModuleLoader__.load({
	id: "@smalltailqwq/dsh-cmmr",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/client/Settings.tsx
		const styles = {
			form: {
				display: "flex",
				flexDirection: "column",
				gap: "18px",
				maxWidth: "560px"
			},
			field: {
				display: "flex",
				flexDirection: "column",
				gap: "6px"
			},
			head: {
				display: "flex",
				alignItems: "center",
				flexWrap: "wrap",
				gap: "8px",
				minHeight: "24px"
			},
			label: {
				display: "flex",
				alignItems: "center",
				gap: "6px",
				fontSize: "13px",
				color: "var(--dsw-alias-label-primary)"
			},
			badges: {
				display: "flex",
				alignItems: "center",
				gap: "4px",
				marginInlineStart: "auto"
			},
			reset: {
				border: 0,
				background: "none",
				padding: 0,
				font: "inherit",
				fontSize: "12px",
				color: "var(--dsw-alias-label-tertiary)",
				cursor: "pointer"
			},
			textarea: {
				border: "0.5px solid var(--dsw-alias-border-l4)",
				borderRadius: "var(--dsw-radius-md)",
				background: "var(--dsw-alias-bg-base)",
				color: "var(--dsw-alias-label-primary)",
				padding: "6px 8px",
				font: "inherit",
				resize: "vertical"
			},
			hint: {
				margin: 0,
				fontSize: "12px",
				lineHeight: "18px",
				color: "var(--dsw-alias-label-tertiary)"
			}
		};
		/** The overridden badge and reset control shared by every field. */
		function OverriddenBadges({ overridden, disabled, onReset, overriddenLabel, resetLabel }) {
			return overridden ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				style: styles.badges,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
					tone: "neutral",
					children: overriddenLabel
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					style: styles.reset,
					disabled,
					onClick: onReset,
					children: resetLabel
				})]
			}) : null;
		}
		/** Label plus the overridden badge and reset control for non-primitive fields. */
		function FieldLabel({ id, label, ...badges }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: styles.head,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
					...id === void 0 ? {} : { htmlFor: id },
					style: styles.label,
					children: label
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(OverriddenBadges, { ...badges })]
			});
		}
		/** Render the bundle configuration form on the Plugins page. */
		function CmmrSettings(props) {
			const { t, edit, resetField, save, discard, useSettings } = props;
			const state = useSettings((value) => value);
			const modeId = (0, react.useId)();
			const indexId = (0, react.useId)();
			const modelsId = (0, react.useId)();
			const verbatimId = (0, react.useId)();
			const disabled = !state.writable || state.saving;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SettingsForm, {
				labels: {
					unavailable: t("unavailable"),
					readOnly: t("readOnly"),
					saveFailed: t("saveFailed"),
					save: t("save"),
					saving: t("saving")
				},
				state,
				onSave: save,
				onDiscard: discard,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: styles.form,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: styles.field,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FieldLabel, {
									label: t("writeMode"),
									overridden: state.writeMode.overridden,
									disabled,
									onReset: () => {
										resetField("writeMode");
									},
									overriddenLabel: t("overridden"),
									resetLabel: t("reset")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SegmentedControl, {
									id: modeId,
									value: state.writeMode.text,
									options: [{
										value: "direct",
										label: t("direct")
									}, {
										value: "review",
										label: t("review")
									}],
									onChange: (next) => {
										edit("writeMode", next);
									},
									label: t("writeMode"),
									disabled
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: styles.hint,
									children: t("writeModeHint")
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SettingsValueField, {
							id: indexId,
							label: t("maxIndexLines"),
							hint: t("maxIndexLinesHint"),
							text: state.maxIndexLines.text,
							overridden: state.maxIndexLines.overridden,
							invalid: state.maxIndexLines.invalid,
							overriddenLabel: t("overridden"),
							resetLabel: t("reset"),
							invalidLabel: t("invalidInteger", { min: "1" }),
							disabled,
							numeric: true,
							onEdit: (text) => {
								edit("maxIndexLines", text);
							},
							onReset: () => {
								resetField("maxIndexLines");
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: styles.field,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(FieldLabel, {
									id: modelsId,
									label: t("trustedModels"),
									overridden: state.trustedModels.overridden,
									disabled,
									onReset: () => {
										resetField("trustedModels");
									},
									overriddenLabel: t("overridden"),
									resetLabel: t("reset")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
									id: modelsId,
									style: styles.textarea,
									rows: 3,
									value: state.trustedModels.text,
									disabled,
									onChange: (event) => {
										edit("trustedModels", event.currentTarget.value);
									}
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: styles.hint,
									children: t("trustedModelsHint")
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.SettingsValueField, {
							id: verbatimId,
							label: t("maxVerbatimChars"),
							hint: t("maxVerbatimCharsHint"),
							text: state.maxVerbatimChars.text,
							overridden: state.maxVerbatimChars.overridden,
							invalid: state.maxVerbatimChars.invalid,
							overriddenLabel: t("overridden"),
							resetLabel: t("reset"),
							invalidLabel: t("invalidInteger", { min: "0" }),
							disabled,
							numeric: true,
							onEdit: (text) => {
								edit("maxVerbatimChars", text);
							},
							onReset: () => {
								resetField("maxVerbatimChars");
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: styles.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: styles.head,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Checkbox, {
									checked: state.guard.text === "true",
									onChange: (next) => {
										edit("guard", String(next));
									},
									label: t("guard"),
									disabled
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(OverriddenBadges, {
									overridden: state.guard.overridden,
									disabled,
									onReset: () => {
										resetField("guard");
									},
									overriddenLabel: t("overridden"),
									resetLabel: t("reset")
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: styles.hint,
								children: t("guardHint")
							})]
						})
					]
				})
			});
		}
		//#endregion
		//#region src/client/locales.ts
		const NS = "settings.cmmr";
		const zh = {
			writeMode: "写入方式",
			writeModeHint: "「先进待审」时所有写入进入待审目录，批准后才生效。",
			direct: "直接生效",
			review: "先进待审",
			maxIndexLines: "索引行数上限",
			maxIndexLinesHint: "一次注入会话的 MEMORY.md 行数。",
			trustedModels: "信任的模型",
			trustedModelsHint: "每行一个模型名，支持通配符 *；留空关闭信任分级。",
			maxVerbatimChars: "原文搬运阈值",
			maxVerbatimCharsHint: "正文与工具输出逐字重合到这个长度就拒绝，0 关闭。",
			guard: "记忆目录守卫",
			guardHint: "禁止绕过记忆工具直接改记忆目录，禁止读取待审和插件私有数据。",
			overridden: "已覆盖",
			reset: "恢复默认",
			invalidInteger: "请输入不小于 {min} 的整数",
			unavailable: "当前部署没有提供这个插件的配置。",
			readOnly: "配置文件只读，无法保存。",
			saveFailed: "保存没有生效，请重试。",
			save: "保存",
			saving: "保存中…"
		};
		const en = {
			writeMode: "Write mode",
			writeModeHint: "In review mode every write goes to the pending directory and takes effect only after approval.",
			direct: "Apply directly",
			review: "Review first",
			maxIndexLines: "Index line cap",
			maxIndexLinesHint: "The number of MEMORY.md lines injected into a session at once.",
			trustedModels: "Trusted models",
			trustedModelsHint: "One model name per line; * is a wildcard. Leave empty to disable trust grading.",
			maxVerbatimChars: "Verbatim threshold",
			maxVerbatimCharsHint: "Reject a body that copies this many characters verbatim from tool output; 0 disables the check.",
			guard: "Memory directory guard",
			guardHint: "Blocks edits that bypass the memory tools and reads of pending or private data.",
			overridden: "Overridden",
			reset: "Reset",
			invalidInteger: "Enter an integer of at least {min}",
			unavailable: "This deployment does not serve configuration for this plugin.",
			readOnly: "The configuration file is read-only.",
			saveFailed: "The save did not take effect. Try again.",
			save: "Save",
			saving: "Saving…"
		};
		//#endregion
		//#region src/client/settings.ts
		const integerField = (field, min) => ({
			field,
			format: (value) => typeof value === "number" ? String(value) : "",
			parse: (text) => {
				const trimmed = text.trim();
				if (trimmed === "") return { kind: "clear" };
				const parsed = Number(trimmed);
				return Number.isInteger(parsed) && parsed >= min ? {
					kind: "set",
					value: parsed
				} : void 0;
			}
		});
		const booleanField = (field) => ({
			field,
			format: (value) => value === true ? "true" : "false",
			parse: (text) => text === "true" || text === "false" ? {
				kind: "set",
				value: text === "true"
			} : void 0
		});
		const modeField = {
			field: "writeMode",
			format: (value) => value === "review" ? "review" : "direct",
			parse: (text) => text === "direct" || text === "review" ? {
				kind: "set",
				value: text
			} : void 0
		};
		const modelsField = {
			field: "trustedModels",
			format: (value) => Array.isArray(value) ? value.join("\n") : "",
			parse: (text) => {
				const models = text.split(/[\n,]/).map((item) => item.trim()).filter((item) => item.length > 0);
				return models.length === 0 ? { kind: "clear" } : {
					kind: "set",
					value: models
				};
			}
		};
		/** Stages edits over the host entry's volatile config and writes them on save. */
		var CmmrSettingsForm = class {
			form;
			state;
			constructor(scope) {
				this.form = new _deepseek_ai_dsh_client_ui_primitives.SettingsFormModel(scope, [
					modeField,
					integerField("maxIndexLines", 1),
					modelsField,
					integerField("maxVerbatimChars", 0),
					booleanField("guard")
				]);
				this.state = this.form.bind(() => ({
					...this.form.shell(),
					writeMode: this.form.field("writeMode"),
					maxIndexLines: this.form.field("maxIndexLines"),
					trustedModels: this.form.field("trustedModels"),
					maxVerbatimChars: this.form.field("maxVerbatimChars"),
					guard: this.form.field("guard")
				}));
			}
			/** Registration face: the state observable and the shared edit/save actions. */
			inject() {
				return {
					hooks: { settings: this.state },
					...this.form.actions()
				};
			}
			dispose() {
				this.form.dispose();
			}
		};
		//#endregion
		//#region src/client/index.ts
		const inject = [
			"slots",
			"locale",
			"configForms"
		];
		/** Loader entry id of the host row whose volatile config this page edits. */
		const SETTINGS_NAMESPACE = "cmmr";
		/** Register the bundle configuration page while its client half is mounted. */
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "cmmr: settings dictionary");
			const form = new CmmrSettingsForm(ctx.configForms.get(SETTINGS_NAMESPACE));
			ctx.effect(() => () => {
				form.dispose();
			}, "cmmr: settings form");
			ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
				name: "plugins.bundle.config",
				key: "@smalltailqwq/dsh-cmmr",
				locale: NS,
				inject: () => form.inject()
			}, CmmrSettings));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
