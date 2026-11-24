declare module 'turndown-plugin-gfm' {
  import type TurndownService from 'turndown';

  /** turndown 插件：接收 service 并为其注册规则 */
  type TurndownPlugin = (service: TurndownService) => void;

  /**
   * 该包仅有 CJS 构建（lib/turndown-plugin-gfm.cjs.js），
   * 通过 `exports.gfm = gfm` 形式导出，Node 原生 ESM 可识别为具名导出。
   */
  export const gfm: TurndownPlugin;
  export const tables: TurndownPlugin;
  export const strikethrough: TurndownPlugin;
  export const taskListItems: TurndownPlugin;
  export const highlightedCodeBlock: TurndownPlugin;
}
