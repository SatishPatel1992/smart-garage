import { useState } from 'react';
import { branches as branchesApi } from '../api/client';
import { useBranch } from '../context/BranchContext';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/PageHeader';

export default function Branches() {
  const { user } = useAuth();
  const { branches, maxBranches, canCreate, refreshBranches, setSelectedBranchId, error: loadError } = useBranch();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

  function initials(value: string) {
    return value.split(' ').map((part) => part[0]).join('').toUpperCase().slice(0, 2);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Branch name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await branchesApi.create({
        name: name.trim(),
        address: address.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      setName('');
      setAddress('');
      setPhone('');
      setShowCreate(false);
      await refreshBranches();
      setSelectedBranchId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create branch.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Branches"
        subtitle={`${branches.length} of ${maxBranches} workshop${maxBranches === 1 ? '' : 's'} on this plan. Customers stay shared. Jobs, stock, and purchase orders stay with the selected branch.`}
        actions={isAdmin ? (
          <button
            type="button"
            className="btn btn-primary btn-create"
            onClick={() => setShowCreate((open) => !open)}
            disabled={!canCreate && !showCreate}
          >
            {showCreate ? 'Cancel' : 'Create branch'}
          </button>
        ) : null}
      />
      <div className="page-content">
        {showCreate && isAdmin ? (
          <div className="card" style={{ maxWidth: 760, marginBottom: 16 }}>
            <div className="card-header">
              <div>
                <div className="card-title">Create Branch</div>
                <div className="card-subtitle">Add another workshop under this garage</div>
              </div>
            </div>
            {error ? (
              <div className="alert alert-danger" style={{ marginBottom: 12 }}>
                <div className="alert-body">{error}</div>
              </div>
            ) : null}
            <form onSubmit={handleCreate}>
              <div className="form-row form-row-2" style={{ marginBottom: 14 }}>
                <div className="form-group">
                  <label>Branch name</label>
                  <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} placeholder="Workshop name" />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label>Address</label>
                <input className="form-control" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Workshop address" />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {loadError ? (
          <div className="alert alert-danger">
            <div className="alert-body">
              {loadError}{' '}
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => void refreshBranches()}>
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {!loadError && !canCreate && isAdmin && !showCreate ? (
          <div className="alert alert-warning">
            <div className="alert-body">
              This plan allows up to {maxBranches} branch{maxBranches === 1 ? '' : 'es'}. Upgrade to add another workshop.
            </div>
          </div>
        ) : null}

        <div className="card list-card">
          <div className="card-header">
            <div className="card-title">All Branches</div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Code</th>
                  <th>Phone</th>
                  <th>Address</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {branches.length === 0 ? (
                  <tr><td colSpan={5}><div className="empty-state"><div className="empty-state-title">No branches</div></div></td></tr>
                ) : (
                  branches.map((branch) => (
                    <tr key={branch.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div className="customer-avatar" style={{ width: 32, height: 32, fontSize: 12 }}>
                            {initials(branch.name)}
                          </div>
                          <span style={{ fontWeight: 600 }}>{branch.name}</span>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{branch.code}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{branch.phone || '—'}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{branch.address || '—'}</td>
                      <td>
                        {branch.isDefault
                          ? <span className="badge badge-admin">Default</span>
                          : <span className="badge badge-active">Active</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
