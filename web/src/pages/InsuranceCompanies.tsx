import { useEffect, useState } from 'react';
import { insurance as insuranceApi } from '../api/client';
import type { InsuranceCompanyDto } from '../api/client';
import PageHeader from '../components/PageHeader';

export default function InsuranceCompanies() {
  const [companies, setCompanies] = useState<InsuranceCompanyDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    insuranceApi.list()
      .then((res) => setCompanies(res.companies))
      .catch(() => setError('Failed to load insurance companies.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => {
    setName('');
    setEditingId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Insurance company name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        const updated = await insuranceApi.update(editingId, { name: trimmed });
        setCompanies((prev) => prev.map((row) => (row.id === updated.id ? updated : row)).sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        const created = await insuranceApi.create({ name: trimmed });
        setCompanies((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save insurance company.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (company: InsuranceCompanyDto) => {
    if (!confirm(`Delete ${company.name}? Jobs already using it will keep the previous selection empty.`)) return;
    setError(null);
    try {
      await insuranceApi.delete(company.id);
      setCompanies((prev) => prev.filter((row) => row.id !== company.id));
      if (editingId === company.id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete insurance company.');
    }
  };

  return (
    <>
      <PageHeader
        title="Insurance Companies"
        subtitle="Master list for this garage. These names appear when you mark a job as an insurance job."
      />
      <div className="page-content">
        {error ? (
          <div className="alert alert-danger" style={{ marginBottom: 16 }}>
            <div className="alert-body">{error}</div>
          </div>
        ) : null}

        <div className="card" style={{ maxWidth: 760, marginBottom: 16 }}>
          <div className="card-header">
            <div>
              <div className="card-title">{editingId ? 'Edit insurance company' : 'Add insurance company'}</div>
              <div className="card-subtitle">Saved only for this organization</div>
            </div>
          </div>
          <form onSubmit={handleSave} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
              <label>Company name</label>
              <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ICICI Lombard" />
            </div>
            {editingId ? (
              <button type="button" className="btn btn-secondary" onClick={resetForm} disabled={saving}>Cancel</button>
            ) : null}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save' : 'Add'}
            </button>
          </form>
        </div>

        <div className="card list-card">
          <div className="card-header">
            <div className="card-title">All insurance companies</div>
          </div>
          {loading ? (
            <div className="loading"><div className="spinner spinner-sm" /></div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company</th>
                    <th style={{ width: 160 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.length === 0 ? (
                    <tr><td colSpan={2}><div className="empty-state"><div className="empty-state-title">No insurance companies</div></div></td></tr>
                  ) : companies.map((company) => (
                    <tr key={company.id}>
                      <td style={{ fontWeight: 600 }}>{company.name}</td>
                      <td>
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setEditingId(company.id); setName(company.name); }}>Edit</button>
                        {' '}
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleDelete(company)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
