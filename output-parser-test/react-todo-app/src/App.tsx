/*
 * App.tsx - React + Vite + TypeScript Todo 应用的主组件
 * 演示了结合 AI 输出解析器（Output Parser）的待办事项管理功能，
 * 包含增删改查、筛选、本地存储持久化和编辑模式等常见交互模式
 */

// 引入 React 状态管理、副作用和引用相关 Hook
import { useState, useEffect, useRef } from 'react'
// 引入组件样式
import './App.css'

// ===== 类型定义 =====
// Todo 项的数据结构：id唯一标识、text内容、completed完成状态、createdAt创建时间戳
interface Todo {
  id: string
  text: string
  completed: boolean
  createdAt: number
}

// 筛选类型：all 全部 / active 未完成 / completed 已完成
type FilterType = 'all' | 'active' | 'completed'

// ===== 常量 =====
// localStorage 中存储 Todo 数据的键名
const STORAGE_KEY = 'react-todo-app-todos'

// ===== 主组件 =====
function App() {
  // todos：所有待办事项列表
  const [todos, setTodos] = useState<Todo[]>([])
  // inputValue：输入框的当前文本
  const [inputValue, setInputValue] = useState('')
  // filter：当前筛选类型，默认显示全部
  const [filter, setFilter] = useState<FilterType>('all')
  // editingId：当前正在编辑的 Todo 项 ID，null 表示未处于编辑状态
  const [editingId, setEditingId] = useState<string | null>(null)
  // editingText：编辑框中的临时文本内容
  const [editingText, setEditingText] = useState('')
  // editInputRef：编辑输入框的 DOM 引用，用于自动聚焦
  const editInputRef = useRef<HTMLInputElement>(null)

  // ===== localStorage 持久化 =====
  // 组件挂载时从 localStorage 加载已保存的 Todo 数据
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        setTodos(JSON.parse(stored))
      } catch {
        // 解析失败则忽略
      }
    }
  }, [])

  // 每当 todos 变化时，自动将最新数据保存到 localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  // 进入编辑模式时自动聚焦并选中编辑框中的文本
  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.select()
    }
  }, [editingId])

  // ===== 业务逻辑 =====
  // 添加新待办事项：校验非空后创建 Todo 对象并插入列表头部
  const handleAdd = () => {
    const text = inputValue.trim()
    if (!text) return
    const newTodo: Todo = {
      id: crypto.randomUUID(),      // 使用浏览器内置的 UUID 生成唯一 ID
      text,
      completed: false,
      createdAt: Date.now(),         // 记录创建时间戳
    }
    setTodos(prev => [newTodo, ...prev])
    setInputValue('')                // 清空输入框
  }

  // 键盘事件处理：按 Enter 时触发添加
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleAdd()
    }
  }

  // 删除指定 ID 的待办事项
  const handleDelete = (id: string) => {
    setTodos(prev => prev.filter(todo => todo.id !== id))
  }

  // 切换指定 Todo 项的完成状态（已完成 <-> 未完成）
  const handleToggle = (id: string) => {
    setTodos(prev =>
      prev.map(todo =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    )
  }

  // 进入编辑模式：设置当前编辑的 ID 并回填原有文本
  const handleEditStart = (todo: Todo) => {
    setEditingId(todo.id)
    setEditingText(todo.text)
  }

  // 保存编辑：校验非空后更新对应 Todo 项的文本，然后退出编辑模式
  const handleEditSave = () => {
    const text = editingText.trim()
    if (text && editingId) {
      setTodos(prev =>
        prev.map(todo =>
          todo.id === editingId ? { ...todo, text } : todo
        )
      )
    }
    setEditingId(null)
    setEditingText('')
  }

  // 取消编辑：清空编辑状态，不保存改动
  const handleEditCancel = () => {
    setEditingId(null)
    setEditingText('')
  }

  // 编辑模式下的键盘事件：Enter 保存，Escape 取消
  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleEditSave()
    } else if (e.key === 'Escape') {
      handleEditCancel()
    }
  }

  // 清除所有已完成的事项
  const handleClearCompleted = () => {
    setTodos(prev => prev.filter(todo => !todo.completed))
  }

  // ===== 筛选 =====
  // 根据当前筛选类型过滤出要显示的 Todo 列表
  const filteredTodos = todos.filter(todo => {
    if (filter === 'active') return !todo.completed
    if (filter === 'completed') return todo.completed
    return true
  })

  // ===== 统计 =====
  // 计算总数、已完成数和未完成数，用于统计栏展示
  const totalCount = todos.length
  const completedCount = todos.filter(t => t.completed).length
  const activeCount = totalCount - completedCount

  // ===== 渲染 =====
  return (
    <div className="app">
      <div className="todo-card">
        {/* 标题区域：应用标题和副标题 */}
        <header className="todo-header">
          <h1 className="todo-title">✨ My Todo List</h1>
          <p className="todo-subtitle">高效管理你的每一天</p>
        </header>

        {/* 统计栏：显示总计、进行中和已完成的数量 */}
        <div className="stats-bar">
          <div className="stat-item">
            <span className="stat-number">{totalCount}</span>
            <span className="stat-label">总计</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-number stat-active">{activeCount}</span>
            <span className="stat-label">进行中</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-number stat-done">{completedCount}</span>
            <span className="stat-label">已完成</span>
          </div>
        </div>

        {/* 输入区：文本输入框 + 添加按钮，支持 Enter 快捷键 */}
        <div className="input-area">
          <input
            type="text"
            className="todo-input"
            placeholder="输入待办事项，按 Enter 添加..."
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button className="btn-add" onClick={handleAdd} disabled={!inputValue.trim()}>
            添加
          </button>
        </div>

        {/* 筛选标签：全部 / 进行中 / 已完成，以及清除已完成按钮 */}
        <div className="filter-tabs">
          {(['all', 'active', 'completed'] as FilterType[]).map(f => (
            <button
              key={f}
              className={`filter-tab ${filter === f ? 'active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? '全部' : f === 'active' ? '进行中' : '已完成'}
            </button>
          ))}
          {completedCount > 0 && (
            <button className="btn-clear" onClick={handleClearCompleted}>
              清除已完成
            </button>
          )}
        </div>

        {/* Todo 列表：遍历 filteredTodos 渲染每一项 */}
        <ul className="todo-list">
          {filteredTodos.map(todo => (
            <li
              key={todo.id}
              className={`todo-item ${todo.completed ? 'completed' : ''} ${editingId === todo.id ? 'editing' : ''}`}
            >
              {/* 复选框：点击切换完成状态 */}
              <button
                className={`checkbox ${todo.completed ? 'checked' : ''}`}
                onClick={() => handleToggle(todo.id)}
                aria-label={todo.completed ? '标记为未完成' : '标记为已完成'}
              >
                {todo.completed && <span className="check-icon">✓</span>}
              </button>

              {/* 编辑模式下显示输入框，否则显示文本（双击可进入编辑） */}
              {editingId === todo.id ? (
                <input
                  ref={editInputRef}
                  type="text"
                  className="edit-input"
                  value={editingText}
                  onChange={e => setEditingText(e.target.value)}
                  onKeyDown={handleEditKeyDown}
                  onBlur={handleEditSave}
                />
              ) : (
                <span
                  className="todo-text"
                  onDoubleClick={() => handleEditStart(todo)}
                >
                  {todo.text}
                </span>
              )}

              {/* 非编辑模式下显示编辑和删除操作按钮 */}
              {editingId !== todo.id && (
                <div className="todo-actions">
                  <button
                    className="btn-icon btn-edit"
                    onClick={() => handleEditStart(todo)}
                    aria-label="编辑"
                    title="编辑"
                  >
                    ✏️
                  </button>
                  <button
                    className="btn-icon btn-delete"
                    onClick={() => handleDelete(todo.id)}
                    aria-label="删除"
                    title="删除"
                  >
                    🗑️
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        {/* 空状态：根据筛选类型显示不同的提示文案 */}
        {filteredTodos.length === 0 && (
          <div className="empty-state">
            <span className="empty-icon">📝</span>
            <p>
              {filter === 'all' && '还没有待办事项，添加一个吧！'}
              {filter === 'active' && '没有进行中的事项'}
              {filter === 'completed' && '还没有完成的事项'}
            </p>
          </div>
        )}

        {/* 底部提示：操作快捷键说明 */}
        <footer className="todo-footer">
          <span>双击文字可编辑 · Enter 保存 · Esc 取消</span>
        </footer>
      </div>
    </div>
  )
}

export default App
