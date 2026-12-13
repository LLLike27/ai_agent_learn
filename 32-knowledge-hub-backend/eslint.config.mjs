// @ts-check
import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * 分工：
 * - ESLint 负责代码质量（推荐规则、类型感知规则）
 * - Prettier 负责格式（缩进、引号、分号、换行）
 * - eslintConfigPrettier 必须放在最后，关闭所有与 Prettier 冲突的格式规则
 */
export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', 'eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      // 允许存量代码中使用 any，避免整仓红波浪线
      '@typescript-eslint/no-explicit-any': 'off',

      // 类型感知规则里与存量 any 数据高度相关的部分先降级为 warning。
      // 等类型补齐后可删除这些覆盖项，恢复 recommendedTypeChecked 的默认 error 级别。
      '@typescript-eslint/no-unsafe-call': 'warn',
      '@typescript-eslint/no-unsafe-assignment': 'warn',
      '@typescript-eslint/no-unsafe-member-access': 'warn',
      '@typescript-eslint/no-unsafe-return': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      '@typescript-eslint/no-base-to-string': 'warn',
      '@typescript-eslint/require-await': 'warn',
      '@typescript-eslint/no-unnecessary-type-assertion': 'warn',
      '@typescript-eslint/no-misused-promises': 'warn',
      '@typescript-eslint/no-redundant-type-constituents': 'warn',
      '@typescript-eslint/no-floating-promises': 'warn',
    },
  },
  // 放在最后：关闭 ESLint 的格式类规则，避免与 Prettier 打架
  eslintConfigPrettier,
);
