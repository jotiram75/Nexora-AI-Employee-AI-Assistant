import React, { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';

const AdminModalContent = () => {
  const [providers, setProviders] = useState([]);
  const [department, setDepartment] = useState('Engineering');
  const [auditLogs, setAuditLogs] = useState([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    adminAPI.listProviders().then(setProviders).catch((e) => setMsg(e.message));
    adminAPI.listOrgAudit().then(setAuditLogs).catch(() => {});
  }, []);

  const toggleDept = async (providerKey, enabled) => {
    try {
      await adminAPI.toggleDepartment({ department, providerKey, enabled });
      setMsg(`Updated ${providerKey} for ${department}: ${enabled ? 'enabled' : 'disabled'}`);
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <div className="space-y-4">
      {msg && (
        <div className="p-2.5 bg-info-fg/15 border border-info-fg/30 rounded-control text-xs text-info-fg">
          {msg}
        </div>
      )}
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-fg-muted">Department:</label>
        <input
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="min-h-[38px] bg-input border border-line rounded-control px-3 text-xs text-fg"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
        {providers.map((p) => (
          <div key={p.key} className="bg-surface border border-line rounded-control p-2.5 flex items-center justify-between text-xs">
            <span className="text-fg font-medium">{p.displayName}</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => toggleDept(p.key, true)}
                className="px-2 py-1 bg-success-solid/15 text-success-fg rounded"
              >
                On
              </button>
              <button
                type="button"
                onClick={() => toggleDept(p.key, false)}
                className="px-2 py-1 bg-danger-solid/15 text-danger-fg rounded"
              >
                Off
              </button>
            </div>
          </div>
        ))}
      </div>
      <h4 className="font-semibold text-xs text-fg-muted pt-2">
        Recent Org Audit Events ({auditLogs.length})
      </h4>
    </div>
  );
};

export default AdminModalContent;
