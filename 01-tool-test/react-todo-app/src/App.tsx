import { useState, useEffect, useRef } from 'react'
import './App.css'

interface Todo {
  id: string
  text: string
  completed: boolean
  createdAt: number
}

type FilterType = 'all' | 'active' | 'completed'

const STORAGE_KEY = 'taskflow_todos_store'

const DEFAULT_TODOS: Todo[] = [
  { id: '1', text: '完成 React TodoList 应用设计', completed: true, createdAt: Date.now() - 3600000 },
  { id: '2', text: '添加炫酷的蓝紫渐变背景和过渡动画', completed: false, createdAt: Date.now() - 1800000 },
  { id: '3', text: '支持本地 localStorage 数据持久化存储', completed: false, createdAt: Date.now() }
]

export default function App() {
  const [todos, setTodos] = useState<Todo[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      return stored ? JSON.parse(stored) : DEFAULT_TODOS
    } catch {
      return DEFAULT_TODOS
    }
  })

  const [inputValue, setInputValue] = useState('')
  const [filter, setFilter] = useState<FilterType>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [deletingIds, setDeletingIds] = useState<string[]>([])

  const editInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.select()
    }
  }, [editingId])

  const handleAddTodo = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = inputValue.trim()
    if (!trimmed) return

    const newTodo: Todo = {
      id: `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      text: trimmed,
      completed: false,
      createdAt: Date.now()
    }

    setTodos(prev => [newTodo, ...prev])
    setInputValue('')
  }

  const handleToggle = (id: string) => {
    setTodos(prev =>
      prev.map(todo =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    )
  }

  const handleDelete = (id: string) => {
    setDeletingIds(prev => [...prev, id])
    setTimeout(() => {
      setTodos(prev => prev.filter(t => t.id !== id))
      setDeletingIds(prev => prev.filter(dId => dId !== id))
    }, 300)
  }

  const handleStartEdit = (todo: Todo) => {
    setEditingId(todo.id)
    setEditValue(todo.text)
  }

  const handleSaveEdit = () => {
    const trimmed = editValue.trim()
    if (trimmed && editingId) {
      setTodos(prev =>
        prev.map(t => (t.id === editingId ? { ...t, text: trimmed } : t))
      )
    }
    setEditingId(null)
    setEditValue('')
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditValue('')
  }

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSaveEdit()
    if (e.key === 'Escape') handleCancelEdit()
  }

  const handleToggleAll = () => {
    const allCompleted = todos.every(t => t.completed)
    setTodos(prev => prev.map(t => ({ ...t, completed: !allCompleted })))
  }

  const handleClearCompleted = () => {
    const completedIds = todos.filter(t => t.completed).map(t => t.id)
    if (completedIds.length === 0) return

    setDeletingIds(prev => [...prev, ...completedIds])
    setTimeout(() => {
      setTodos(prev => prev.filter(t => !t.completed))
      setDeletingIds(prev => prev.filter(id => !completedIds.includes(id)))
    }, 300)
  }

  const totalCount = todos.length
  const completedCount = todos.filter(t => t.completed).length
  const activeCount = totalCount - completedCount
  const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

  const filteredTodos = todos.filter(todo => {
    if (filter === 'active') return !todo.completed
    if (filter === 'completed') return todo.completed
    return true
  })

  return (
    <div className="todo-app-wrapper">
      <div className="todo-container">
        {/* Header */}
        <header className="todo-header">
          <div className="title-icon">✨</div>
          <h1 className="todo-main-title">TaskFlow 待办清单</h1>
          <p className="todo-subtitle">高效计划每一刻，保持专注与敏捷</p>
        </header>

        {/* Stats */}
        <div className="stats-container">
          <div className="stat-card">
            <span className="stat-num">{totalCount}</span>
            <span className="stat-label">全部任务</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-card">
            <span className="stat-num stat-blue">{activeCount}</span>
            <span className="stat-label">进行中</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-card">
            <span className="stat-num stat-green">{completedCount}</span>
            <span className="stat-label">已完成</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-card">
            <span className="stat-num stat-purple">{completionRate}%</span>
            <span className="stat-label">完成率</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${completionRate}%` }}
          />
        </div>

        {/* Input Form */}
        <form className="todo-input-bar" onSubmit={handleAddTodo}>
          <input
            type="text"
            className="task-input"
            placeholder="输入待办事项，按 Enter 键添加..."
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
          />
          <button
            type="submit"
            className="btn-add-task"
            disabled={!inputValue.trim()}
          >
            <span className="btn-icon">＋</span>
            <span>添加</span>
          </button>
        </form>

        {/* Filter and Actions Toolbar */}
        <div className="toolbar-container">
          <div className="tabs-segmented">
            <button
              type="button"
              className={`tab-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              全部 ({totalCount})
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'active' ? 'active' : ''}`}
              onClick={() => setFilter('active')}
            >
              进行中 ({activeCount})
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'completed' ? 'active' : ''}`}
              onClick={() => setFilter('completed')}
            >
              已完成 ({completedCount})
            </button>
          </div>

          <div className="actions-cluster">
            {totalCount > 0 && (
              <button
                type="button"
                className="text-action-btn"
                onClick={handleToggleAll}
              >
                {todos.every(t => t.completed) ? '全部取消' : '全选完成'}
              </button>
            )}
            {completedCount > 0 && (
              <button
                type="button"
                className="text-action-btn danger-text"
                onClick={handleClearCompleted}
              >
                清除已完成
              </button>
            )}
          </div>
        </div>

        {/* Todo List Items */}
        <ul className="todo-items-list">
          {filteredTodos.length === 0 ? (
            <li className="empty-placeholder">
              <div className="empty-illu">📝</div>
              <p className="empty-text">
                {filter === 'all' && '暂无待办事项，快添加一条吧！'}
                {filter === 'active' && '太棒了，所有任务都已完成！'}
                {filter === 'completed' && '还没有已完成的任务，继续加油！'}
              </p>
            </li>
          ) : (
            filteredTodos.map(todo => {
              const isDeleting = deletingIds.includes(todo.id)
              const isEditing = editingId === todo.id

              return (
                <li
                  key={todo.id}
                  className={`todo-row-item ${todo.completed ? 'is-completed' : ''} ${
                    isDeleting ? 'is-deleting' : ''
                  } ${isEditing ? 'is-editing' : ''}`}
                >
                  <div className="todo-row-content">
                    {/* Checkbox */}
                    <button
                      type="button"
                      className={`check-circle ${todo.completed ? 'is-checked' : ''}`}
                      onClick={() => handleToggle(todo.id)}
                      title={todo.completed ? '标为未完成' : '标为已完成'}
                      aria-label="切换状态"
                    >
                      {todo.completed && (
                        <svg className="check-svg-icon" viewBox="0 0 24 24">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>

                    {/* Todo Text or Inline Edit */}
                    {isEditing ? (
                      <input
                        ref={editInputRef}
                        type="text"
                        className="inline-edit-input"
                        value={editValue}
                        onChange={e => setEditValue(e.target.value)}
                        onKeyDown={handleEditKeyDown}
                        onBlur={handleSaveEdit}
                      />
                    ) : (
                      <div
                        className="todo-text-wrap"
                        onDoubleClick={() => handleStartEdit(todo)}
                        title="双击编辑"
                      >
                        <span className="todo-title-text">{todo.text}</span>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="item-actions">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            className="icon-button btn-confirm"
                            onClick={handleSaveEdit}
                            title="保存"
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            className="icon-button btn-discard"
                            onClick={handleCancelEdit}
                            title="取消"
                          >
                            ✕
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="icon-button btn-edit-item"
                            onClick={() => handleStartEdit(todo)}
                            title="编辑任务"
                          >
                            <svg className="svg-icon" viewBox="0 0 24 24">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="icon-button btn-delete-item"
                            onClick={() => handleDelete(todo.id)}
                            title="删除任务"
                          >
                            <svg className="svg-icon" viewBox="0 0 24 24">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              )
            })
          )}
        </ul>

        {/* Footer */}
        <footer className="todo-bottom-bar">
          <span className="hint-label">💡 提示：双击任意任务文本可快速编辑</span>
        </footer>
      </div>
    </div>
  )
}
