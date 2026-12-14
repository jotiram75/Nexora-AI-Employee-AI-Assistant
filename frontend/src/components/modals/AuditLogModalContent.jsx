import React, { useEffect, useState } from 'react';
import { auditAPI } from '../../services/api';

const AuditLogModalContent = ({ user }) => {
  const [logs, setLogs] = useState([]);
  const [providerFilter, setProviderFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');

  useEffect(() => {
    auditAPI.list(user.id, providerFilter).then((data) => {
      const filtered = riskFilter
        ? (data || []).filter((r) => r.riskLevel === riskFilter)
        : data || [];
      setLogs(filtered);
    }).catch(() => setLogs([]));
  }, [user.id, providerFilter, riskFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          placeholder="Filter by provider (gmail, calendar, slack)..."
          className="min-h-[40px] bg-input border border-line rounded-control px-3 text-xs text-fg placeholder:text-fg-placeholder w-64"
        />
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="min-h-[40px] bg-input border border-line rounded-control px-3 text-xs text-fg"
        >
          <option value="">All risks</option>
          <option value="READ">READ</option>
          <option value="WRITE">WRITE</option>
          <option value="SENSITIVE">SENSITIVE</option>
          <option value="BLOCKED">BLOCKED</option>
        </select>
      </div>
      <div className="overflow-x-auto border border-line rounded-card">
        <table className="w-full text-xs text-left">
          <thead className="bg-surface text-fg-muted border-b border-line">
            <tr>
              <th className="p-3">Time</th>
              <th className="p-3">Provider</th>
              <th className="p-3">Tool</th>
              <th className="p-3">Risk</th>
              <th className="p-3">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan="5" className="p-4 text-center text-fg-muted">No audit entries yet.</td></tr>
            ) : (
              logs.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="p-3 text-fg-muted whitespace-nowrap">{new Date(row.createdAt).toLocaleString()}</td>
                  <td className="p-3 font-medium text-fg">{row.providerKey}</td>
                  <td className="p-3 font-mono text-link">{row.toolName}</td>
                  <td className="p-3">{row.riskLevel}</td>
                  <td className="p-3 text-fg-muted">{row.outcome}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AuditLogModalContent;
