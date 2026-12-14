import React, { useEffect, useState } from 'react';
import { workflowsAPI } from '../../services/api';
import { Play, Trash2, Plus } from 'lucide-react';

const WorkflowsModalContent = ({ user }) => {
  const [workflows, setWorkflows] = useState([]);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('cron:0 9 * * 1');
  const [prompt, setPrompt] = useState('');
  const [status, setStatus] = useState('');

  const load = () => workflowsAPI.list(user.id).then(setWorkflows).catch(() => setWorkflows([]));

  useEffect(() => {
    load();
  }, [user.id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !prompt.trim()) return;
    await workflowsAPI.create({
      userId: user.id,
      name,
      trigger,
      promptOrSteps: JSON.stringify({ prompt }),
      enabled: true,
    });
    setName('');
    setPrompt('');
    await load();
  };

  const handleRun = async (id) => {
    const res = await workflowsAPI.runNow(id);
    setStatus(`Triggered workflow #${id}: ${res?.status || 'ok'}`);
    await load();
  };

  return (
    <div className="space-y-4">
      {status && (
        <div className="p-2.5 bg-success-solid/15 border border-success-fg/30 rounded-control text-xs text-success-fg">
          {status}
        </div>
      )}
      <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-2 bg-surface p-3 rounded-card border border-line">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Workflow name"
          className="min-h-[40px] bg-input border border-line rounded-control px-3 text-xs text-fg placeholder:text-fg-placeholder"
        />
        <select
          value={trigger}
          onChange={(e) => setTrigger(e.target.value)}
          className="min-h-[40px] bg-input border border-line rounded-control px-3 text-xs text-fg"
        >
          <option value="cron:0 9 * * 1">Every Monday at 9:00 AM</option>
          <option value="cron:0 9 * * 1-5">Weekdays at 9:00 AM</option>
          <option value="manual">Manual run only</option>
        </select>
        <div className="flex gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Prompt (e.g. Summarize last week's emails)"
            className="flex-1 min-h-[40px] bg-input border border-line rounded-control px-3 text-xs text-fg placeholder:text-fg-placeholder"
          />
          <button type="submit" className="min-h-[40px] px-3 bg-primary-gradient text-white rounded-control text-xs font-semibold flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {workflows.map((wf) => (
          <div key={wf.id} className="flex items-center justify-between border border-line rounded-card p-3 bg-surface">
            <div>
              <p className="text-sm font-semibold text-fg">{wf.name}</p>
              <p className="text-[11px] text-fg-muted">
                Trigger: {wf.trigger} • Last run: {wf.lastRun ? new Date(wf.lastRun).toLocaleString() : 'Never'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleRun(wf.id)}
                className="px-3 py-1.5 bg-success-solid text-white rounded-control text-xs font-medium flex items-center gap-1"
              >
                <Play className="w-3 h-3" /> Run
              </button>
              <button
                type="button"
                aria-label={`Delete ${wf.name}`}
                onClick={() => workflowsAPI.delete(wf.id).then(load)}
                className="p-2 text-danger-fg hover:bg-danger-solid/15 rounded-control"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default WorkflowsModalContent;
