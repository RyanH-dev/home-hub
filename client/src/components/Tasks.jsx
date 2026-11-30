import { useState, useEffect, useCallback } from 'react';
import SwipeRow from './SwipeRow.jsx';

function fmtDue(due) {
  if (!due) return null;
  const d = new Date(due);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const isOverdue = d < today;
  const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return { label, overdue: isOverdue };
}

export default function Tasks({ onSent }) {
  const [tasks,        setTasks]        = useState([]);
  const [error,        setError]        = useState(null);
  const [unconfigured, setUnconfigured] = useState(false);

  const fetchTasks = useCallback(async () => {
    try {
      const data = await fetch('/api/tasks').then(r => r.json());
      if (data.error === 'TASKS_SCOPE_MISSING') {
        setUnconfigured(true);
      } else if (data.error?.includes('REFRESH_TOKEN')) {
        setUnconfigured(true);
      } else {
        setUnconfigured(false);
        setError(data.error ?? null);
        setTasks(data.tasks ?? []);
      }
    } catch {
      setError('Could not reach server');
    }
  }, []);

  useEffect(() => {
    fetchTasks();
    const t = setInterval(fetchTasks, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [fetchTasks]);

  async function complete(task) {
    // Optimistic remove
    setTasks(prev => prev.filter(t => t.id !== task.id));
    try {
      await fetch(`/api/tasks/${task.taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: task.listId, status: 'completed' }),
      });
    } catch {
      // Restore on failure
      setTasks(prev => [...prev, task].sort((a, b) => a.listName.localeCompare(b.listName)));
    }
  }

  if (unconfigured) {
    return (
      <div>
        <h2 className="section-heading">Tasks</h2>
        <div className="cal-notice">
          <strong>Google Tasks not connected.</strong><br />
          Run <code>node scripts/get-token.js</code> on the Pi to get a new refresh token
          that includes Tasks access, then paste it into <code>.env</code> and restart.
        </div>
      </div>
    );
  }

  // Group by list name
  const lists = [...new Set(tasks.map(t => t.listName))];

  return (
    <div>
      <h2 className="section-heading">Tasks</h2>

      {error && <div className="cal-error">{error}</div>}

      {tasks.length === 0 && !error && (
        <div className="empty-state">No open tasks — nice work!</div>
      )}

      {lists.map(listName => {
        const rows = tasks.filter(t => t.listName === listName);
        return (
          <div key={listName} className="task-group">
            <div className="task-list-label">{listName}</div>
            {rows.map(task => {
              const due = fmtDue(task.due);
              return (
                <SwipeRow key={task.id} text={task.title} type="task" onSent={onSent}>
                  <div className="task-item">
                    <input
                      type="checkbox"
                      className="task-cb"
                      onChange={() => complete(task)}
                    />
                    <div className="task-body">
                      <div className="task-title">{task.title}</div>
                      {task.notes && <div className="task-notes">{task.notes}</div>}
                    </div>
                    {due && (
                      <span className={`task-due${due.overdue ? ' overdue' : ''}`}>
                        {due.label}
                      </span>
                    )}
                  </div>
                </SwipeRow>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
