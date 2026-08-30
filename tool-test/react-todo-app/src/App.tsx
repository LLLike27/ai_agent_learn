// ============================================
// TodoList 应用根组件
// 演示 React 函数组件 + TypeScript + Hooks 的完整用法
// 功能：添加、删除、编辑、标记完成、分类筛选、统计、localStorage 持久化
// ============================================

// useState：管理组件状态（待办列表、输入框、筛选条件等）
// useEffect：副作用钩子，用于数据持久化（保存到 localStorage）
// useRef：引用 DOM 元素，用于编辑时自动聚焦输入框
import { useState, useEffect, useRef } from 'react'
// 引入组件样式
import './App.css'

// Todo 接口：定义单个待办事项的数据结构
interface Todo {
  id: number        // 唯一标识（用 Date.now() 生成）
  text: string      // 待办内容
  completed: boolean // 是否已完成
  createdAt: number // 创建时间戳
}

// 筛选类型：all（全部）| active（进行中）| completed（已完成）
type FilterType = 'all' | 'active' | 'completed'

// localStorage 存储键名
const STORAGE_KEY = 'react-todo-app-todos'

function App() {
  // 待办列表状态：初始值从 localStorage 读取，实现数据持久化
  const [todos, setTodos] = useState<Todo[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      // 有缓存则解析 JSON，无则返回空数组
      return stored ? JSON.parse(stored) : []
    } catch {
      // 解析失败时返回空数组，避免页面崩溃
      return []
    }
  })
  const [inputText, setInputText] = useState('')            // 输入框文本
  const [filter, setFilter] = useState<FilterType>('all')   // 当前筛选类型
  const [editingId, setEditingId] = useState<number | null>(null) // 正在编辑的 todo ID
  const [editText, setEditText] = useState('')              // 编辑框中的文本
  const editInputRef = useRef<HTMLInputElement>(null)        // 编辑输入框的引用，用于自动聚焦

  // localStorage 持久化：每次 todos 变化时自动保存
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  // 编辑时自动聚焦：当 editingId 变化（进入编辑模式）时聚焦编辑框
  useEffect(() => {
    if (editingId !== null && editInputRef.current) {
      editInputRef.current.focus()   // 聚焦
      editInputRef.current.select()  // 选中已有文本，方便直接替换
    }
  }, [editingId])

  // 添加 todo
  const handleAdd = () => {
    const trimmed = inputText.trim()
    if (!trimmed) return // 空内容不添加
    const newTodo: Todo = {
      id: Date.now(),  // 以当前时间戳作为唯一 ID
      text: trimmed,
      completed: false,
      createdAt: Date.now(),
    }
    setTodos(prev => [newTodo, ...prev]) // 新 todo 插入到列表最前面
    setInputText('') // 清空输入框
  }

  // 回车键添加
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleAdd()
  }

  // 删除 todo：按 id 过滤掉目标项
  const handleDelete = (id: number) => {
    setTodos(prev => prev.filter(todo => todo.id !== id))
  }

  // 切换完成状态：按 id 找到目标项，取反其 completed
  const handleToggle = (id: number) => {
    setTodos(prev =>
      prev.map(todo =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    )
  }

  // 开始编辑：设置 editingId 并把当前文本填入编辑框
  const handleStartEdit = (todo: Todo) => {
    setEditingId(todo.id)
    setEditText(todo.text)
  }

  // 保存编辑
  const handleSaveEdit = () => {
    const trimmed = editText.trim()
    if (trimmed) {
      // 更新对应 todo 的文本
      setTodos(prev =>
        prev.map(todo =>
          todo.id === editingId ? { ...todo, text: trimmed } : todo
        )
      )
    }
    setEditingId(null) // 退出编辑模式
    setEditText('')
  }

  // 取消编辑：不保存，直接退出编辑模式
  const handleCancelEdit = () => {
    setEditingId(null)
    setEditText('')
  }

  // 编辑输入框键盘事件：Enter 保存，Escape 取消
  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSaveEdit()
    if (e.key === 'Escape') handleCancelEdit()
  }

  // 清除所有已完成的 todo
  const handleClearCompleted = () => {
    setTodos(prev => prev.filter(todo => !todo.completed))
  }

  // 切换全部完成/全部取消完成
  const handleToggleAll = () => {
    const allCompleted = todos.every(t => t.completed) // 检查是否全部已完成
    setTodos(prev => prev.map(todo => ({ ...todo, completed: !allCompleted })))
  }

  // 根据筛选条件过滤 todo 列表
  const filteredTodos = todos.filter(todo => {
    if (filter === 'active') return !todo.completed    // 仅显示未完成
    if (filter === 'completed') return todo.completed  // 仅显示已完成
    return true // 'all' 显示全部
  })

  // 统计数据
  const total = todos.length                                    // 总数
  const completedCount = todos.filter(t => t.completed).length  // 已完成数
  const activeCount = total - completedCount                    // 进行中数
  const progress = total > 0 ? Math.round((completedCount / total) * 100) : 0  // 完成百分比

  return (
    <div className="app">
      <div className="todo-card">
        {/* 头部 */}
        <header className="todo-header">
          <h1 className="todo-title">✨ My Todos</h1>
          <p className="todo-subtitle">高效管理你的每一天</p>
        </header>

        {/* 统计信息 */}
        <div className="stats-bar">
          <div className="stat-item">
            <span className="stat-value">{total}</span>
            <span className="stat-label">总计</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-value stat-active">{activeCount}</span>
            <span className="stat-label">进行中</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-value stat-done">{completedCount}</span>
            <span className="stat-label">已完成</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-value stat-progress">{progress}%</span>
            <span className="stat-label">完成率</span>
          </div>
        </div>

        {/* 进度条 */}
        <div className="progress-bar-container">
          <div
            className="progress-bar-fill"
            style={{ width: `${progress}%` }} // 动态宽度
          />
        </div>

        {/* 输入区域 */}
        <div className="input-section">
          <input
            type="text"
            className="todo-input"
            placeholder="输入新的待办事项..."
            value={inputText}
            onChange={e => setInputText(e.target.value)} // 受控组件：输入变化时更新状态
            onKeyDown={handleKeyDown}                     // 回车提交
          />
          <button className="btn-add" onClick={handleAdd} disabled={!inputText.trim()}>
            <span>添加</span>
          </button>
        </div>

        {/* 工具栏：筛选 + 批量操作 */}
        <div className="toolbar">
          <div className="filter-group">
            {(['all', 'active', 'completed'] as FilterType[]).map(f => (
              <button
                key={f}
                className={`filter-btn ${filter === f ? 'active' : ''}`} // 当前选中高亮
                onClick={() => setFilter(f)}
              >
                {f === 'all' ? '全部' : f === 'active' ? '进行中' : '已完成'}
              </button>
            ))}
          </div>
          <div className="toolbar-actions">
            <button
              className="btn-text"
              onClick={handleToggleAll}
              disabled={todos.length === 0}
            >
              {todos.every(t => t.completed) && todos.length > 0 ? '取消全选' : '全部完成'}
            </button>
            <button
              className="btn-text btn-danger"
              onClick={handleClearCompleted}
              disabled={completedCount === 0}
            >
              清除已完成
            </button>
          </div>
        </div>

        {/* Todo 列表 */}
        <ul className="todo-list">
          {/* 空状态提示 */}
          {filteredTodos.length === 0 && (
            <li className="empty-state">
              <div className="empty-icon">📋</div>
              <p>
                {filter === 'all' && '还没有待办事项，添加一个吧！'}
                {filter === 'active' && '没有进行中的任务'}
                {filter === 'completed' && '还没有完成的任务'}
              </p>
            </li>
          )}
          {filteredTodos.map(todo => (
            <li
              key={todo.id}
              className={`todo-item ${todo.completed ? 'completed' : ''} ${
                editingId === todo.id ? 'editing' : ''
              }`}
            >
              <div className="todo-item-inner">
                {/* 复选框：点击切换完成状态 */}
                <button
                  className={`checkbox ${todo.completed ? 'checked' : ''}`}
                  onClick={() => handleToggle(todo.id)}
                  aria-label={todo.completed ? '标记为未完成' : '标记为已完成'}
                >
                  {todo.completed && (
                    <svg viewBox="0 0 24 24" className="check-icon">
                      <path
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  )}
                </button>

                {/* 文本 / 编辑框：双击进入编辑模式 */}
                {editingId === todo.id ? (
                  <input
                    ref={editInputRef}    // 连接 useRef，用于自动聚焦
                    type="text"
                    className="edit-input"
                    value={editText}
                    onChange={e => setEditText(e.target.value)} // 编辑文本变化
                    onKeyDown={handleEditKeyDown}               // Enter 保存 / Escape 取消
                    onBlur={handleSaveEdit}                     // 失焦时自动保存
                  />
                ) : (
                  <span
                    className="todo-text"
                    onDoubleClick={() => handleStartEdit(todo)} // 双击进入编辑
                    title="双击编辑"
                  >
                    {todo.text}
                  </span>
                )}

                {/* 操作按钮：编辑模式下显示保存/取消，否则显示编辑/删除 */}
                {editingId === todo.id ? (
                  <div className="edit-actions">
                    <button className="btn-icon btn-save" onClick={handleSaveEdit}>
                      ✓
                    </button>
                    <button className="btn-icon btn-cancel" onClick={handleCancelEdit}>
                      ✕
                    </button>
                  </div>
                ) : (
                  <div className="todo-actions">
                    <button
                      className="btn-icon btn-edit"
                      onClick={() => handleStartEdit(todo)}
                      title="编辑"
                    >
                      <svg viewBox="0 0 24 24" className="icon-svg">
                        <path
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"
                        />
                      </svg>
                    </button>
                    <button
                      className="btn-icon btn-delete"
                      onClick={() => handleDelete(todo.id)}
                      title="删除"
                    >
                      <svg viewBox="0 0 24 24" className="icon-svg">
                        <path
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6"
                        />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>

        {/* 底部提示 */}
        <footer className="todo-footer">
          <span className="footer-hint">💡 双击待办可编辑文字</span>
        </footer>
      </div>
    </div>
  )
}

export default App
