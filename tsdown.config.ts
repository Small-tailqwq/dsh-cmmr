import { defineConfig } from 'tsdown'

// 浏览器半侧从宿主模块表取这些模块；其余依赖打进包里。
const CLIENT_ID = '@smalltailqwq/dsh-cmmr'
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
]

export default defineConfig([
  // Host 入口：dsh 核心包与 schemastery 留给宿主（peer / dependency），yaml 打进包里。
  {
    entry: ['src/index.ts'],
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    outDir: 'dist',
    fixedExtension: true,
    dts: false,
    clean: true,
    deps: { alwaysBundle: ['yaml'] },
  },
  // Client 入口：CJS 工厂，由浏览器模块表按包名注册；react 与 primitives 不重复打包。
  {
    entry: { client: 'src/client/index.ts' },
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    outDir: 'dist',
    dts: false,
    clean: false,
    deps: { neverBundle: CLIENT_EXTERNALS },
    outputOptions: {
      entryFileNames: 'client.cjs',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(CLIENT_ID)}, factory: (require) => {`,
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
])
