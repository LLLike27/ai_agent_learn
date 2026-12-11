# knowledge-hub-frontend-vue

对接 `knowledge-hub-backend` 的 Vue 3 管理台（Vite + Ant Design Vue）。

## 本地运行

后端先起在 `http://localhost:3000`。

```bash
cd knowledge-hub-frontend-vue
pnpm install
pnpm dev
```

浏览器打开 `http://localhost:5173`。开发时 `/api` 会代理到 3000。

预置账号：`user` / `123456`（文档与检索），`admin` / `123456`（系统管理），`reviewer` / `123456`（审核）。
