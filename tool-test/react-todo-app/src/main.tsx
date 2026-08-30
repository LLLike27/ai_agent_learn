// ============================================
// React 应用入口文件
// 负责把 App 组件挂载到 HTML 的 #root 节点上
// ============================================

// StrictMode：React 严格模式，开发环境下会额外执行副作用以暴露潜在问题
import { StrictMode } from 'react'
// createRoot：React 18+ 的 DOM 渲染入口
import { createRoot } from 'react-dom/client'
// 引入全局样式
import './index.css'
// 引入根组件 App
import App from './App.tsx'

// createRoot() 绑定到 id 为 root 的 DOM 元素（! 表示该元素一定存在）
createRoot(document.getElementById('root')!).render(
  // StrictMode 包裹组件，开启严格模式检查
  <StrictMode>
    <App />
  </StrictMode>,
)
