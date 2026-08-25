import { useState, useEffect, useRef } from 'react'
import './App.css'

interface Todo {
  id: number
  text: string
  completed: boolean
  createdAt: number
}

type FilterType = 'all' | 'active' | 'completed'

const STORAGE_KEY = 'react-todo-app-todos'

function App() {
  const [todos, setTodos] = useState<Todo[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })
  const [inputText, setInputText] = useState('')
  const [filter, setFilter] = useState<FilterType>('all')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editText, setEditText] = useState('')
  const editInputRef = useRef<HTMLInputElement>(null)

  // localStorage 持久化
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  // 编辑时自动聚焦
  useEffect(() => {
    if (editingId !== null && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.select()
    }
  }, [editingId])

  // 添加 todo
  const handleAdd = () => {
    const trimmed = inputText.trim()
    if (!trimmed) return
    const newTodo: Todo = {
      id: Date.now(),
      text: trimmed,
      completed: false,
      createdAt: Date.now(),
    }
    setTodos(prev => [newTodo, ...prev])
    setInputText('')
  }

  // 回车添加
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleAdd()
  }

  // 删除 todo
  const handleDelete = (id: number) => {
    setTodos(prev => prev.filter(todo => todo.id !== id))
  }

  // 切换完成状态
  const handleToggle = (id: number) => {
    setTodos(prev =>
      prev.map(todo =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    )
  }

  // 开始编辑
  const handleStartEdit = (todo: Todo) => {
    setEditingId(todo.id)
    setEditText(todo.text)
  }

  // 保存编辑
  const handleSaveEdit = () => {
    const trimmed = editText.trim()
    if (trimmed) {
      setTodos(prev =>
        prev.map(todo =>
          todo.id === editingId ? { ...todo, text: trimmed } : todo
        )
      )
    }
    setEditingId(null)
    setEditText('')
  }

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingId(null)
    setEditText('')
  }

  // 编辑输入框键盘事件
  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSaveEdit()
    if (e.key === 'Escape') handleCancelEdit()
  }

  // 清除已完成
  const handleClearCompleted = () => {
    setTodos(prev => prev.filter(todo => !todo.completed))
  }

  // 切换全部完成/全部未完成
  const handleToggleAll = () => {
    const allCompleted = todos.every(t => t.completed)
    setTodos(prev => prev.map(todo => ({ ...todo, completed: !allCompleted })))
  }

  // 筛选
  const filteredTodos = todos.filter(todo => {
    if (filter === 'active') return !todo.completed
    if (filter === 'completed') return todo.completed
    return true
  })

  // 统计
  const total = todos.length
  const completedCount = todos.filter(t => t.completed).length
  const activeCount = total - completedCount
  const progress = total > 0 ? Math.round((completedCount / total) * 100) : 0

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
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* 输入区域 */}
        <div className="input-section">
          <input
            type="text"
            className="todo-input"
            placeholder="输入新的待办事项..."
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button className="btn-add" onClick={handleAdd} disabled={!inputText.trim()}>
            <span>添加</span>
          </button>
        </div>

        {/* 工具栏 */}
        <div className="toolbar">
          <div className="filter-group">
            {(['all', 'active', 'completed'] as FilterType[]).map(f => (
              <button
                key={f}
                className={`filter-btn ${filter === f ? 'active' : ''}`}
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
                {/* 复选框 */}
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

                {/* 文本 / 编辑框 */}
                {editingId === todo.id ? (
                  <input
                    ref={editInputRef}
                    type="text"
                    className="edit-input"
                    value={editText}
                    onChange={e => setEditText(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    onBlur={handleSaveEdit}
                  />
                ) : (
                  <span
                    className="todo-text"
                    onDoubleClick={() => handleStartEdit(todo)}
                    title="双击编辑"
                  >
                    {todo.text}
                  </span>
                )}

                {/* 操作按钮 */}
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

        {/* 底部 */}
        <footer className="todo-footer">
          <span className="footer-hint">💡 双击待办可编辑文字</span>
        </footer>
      </div>
    </div>
  )
}

export default App
