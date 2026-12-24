import { useState } from 'react';
import { branches as branchesApi } from '../api/client';
import { useBranch } from '../context/BranchContext';
import { useAuth } from '../context/AuthContext';

export default function Branches() {
  const { user } = useAuth();
  const { branches, maxBranches, canCreate, refreshBranches, setSelectedBranchId } = useBranch();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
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
      await refreshBranches();
      setSelectedBranchId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create branch.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Branches</h1>
          <p className="page-subtitle">
            {branches.length} of {maxBranches} workshop{maxBranches === 1 ? '' : 's'} on this plan.
            Customers stay shared across branches. Jobs, stock, and purchase orders stay with the selected branch.
          </p>
        </div>
      </div>

      <div className="card list-card" style={{ marginBottom: 16 }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Branch</th>
                <th>Code</th>
                <th>Phone</th>
                <th>Address</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => (
                <tr key={branch.id}>
                  <td>
                    {branch.name}
                    {branch.isDefault ? ' · Default' : ''}
                  </td>
                  <td>{branch.code}</td>
                  <td>{branch.phone || '—'}</td>
                  <td>{branch.address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isAdmin ? (
        <div className="card">
          <h2 className="page-title" style={{ fontSize: '1.05rem', marginBottom: 12 }}>Add a branch</h2>
          {canCreate ? (
            <form onSubmit={handleCreate}>
              <div className="form-row form-row-2" style={{ marginBottom: 14 }}>
                <div className="form-group">
                  <label>Branch name</label>
                  <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label>Address</label>
                <input className="form-control" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              {error ? <div className="alert alert-danger" style={{ marginBottom: 12 }}><div className="alert-body">{error}</div></div> : null}
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Create branch'}
              </button>
            </form>
          ) : (
            <p>
              This plan allows up to {maxBranches} branch{maxBranches === 1 ? '' : 'es'}. Upgrade to add another workshop.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
