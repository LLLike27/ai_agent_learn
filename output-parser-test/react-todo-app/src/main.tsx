/*
 * main.tsx - React + Vite + TypeScript Todo 应用的入口文件
 * 负责将 React 组件挂载到 DOM 根节点上
 */

// 引入 React 的 StrictMode 开发辅助组件，用于检测潜在问题
import { StrictMode } from 'react'
// 引入 createRoot 用于 React 18 的并发模式渲染
import { createRoot } from 'react-dom/client'
// 引入主应用组件 App
import App from './App.tsx'

// 创建 React 根节点并渲染 App 组件到 #root 元素上
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
