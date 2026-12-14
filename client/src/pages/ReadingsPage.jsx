import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { formatDate, SLOTS, todayLocal } from '../lib/slots';
import Pagination from '../components/Pagination';
import ReadingForm from '../components/ReadingForm';
import StatusBadge from '../components/StatusBadge';
import { useConfirm } from '../components/ui';

/** Every reading, newest first, with filters, paging, edit, delete and CSV export. */
export default function ReadingsPage({ patientId = null }) {
  const readOnly = patientId !== null;
  const [filters, setFilters] = useState({ from: '', to: '', slot: '' });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  // Rows slide in from the side you paged towards.
  const [direction, setDirection] = useState('next');
  const [removing, setRemoving] = useState(null);
  const confirm = useConfirm();
  // Only the answer to the newest request is shown.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const params = { ...filters, page, limit: 15 };
      const next = readOnly ? await api.patientReadings(patientId, params) : await api.listReadings(params);
      if (request !== latest.current) return;
      // Deleting the only reading on the last page would leave an empty page.
      if (page > next.pagination.totalPages) {
        setPage(next.pagination.totalPages);
        return;
      }
      setResult(next);
      setError('');
    } catch (err) {
      if (request === latest.current) setError(err.message);
    }
  }, [filters, page, patientId, readOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilter = (field) => (e) => {
    setFilters((f) => ({ ...f, [field]: e.target.value }));
    setPage(1);
  };

  async function remove(r) {
    const ok = await confirm({
      title: 'Delete this reading?',
      body: `The ${r.slotLabel} reading of ${r.value} mg/dl on ${formatDate(r.date)} will be removed from your log and reports.`,
      confirmLabel: 'Delete reading',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteReading(r.id);
      // Let the row fold away before the list reloads.
      setRemoving(r.id);
      await new Promise((done) => setTimeout(done, 320));
      setRemoving(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function exportCsv() {
    try {
      const blob = await api.downloadCsv({ from: filters.from, to: filters.to, slot: filters.slot });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: 'sweety-readings.csv' });
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      {!readOnly && (
        <header className="page-head">
          <div>
            <h1>All readings</h1>
            <p className="muted">Newest first. Choose a reading to edit it.</p>
          </div>
          <button className="btn btn-quiet" onClick={exportCsv}>
            Download CSV
          </button>
        </header>
      )}

      <div className="filters" role="search">
        <div className="field inline">
          <label htmlFor="from">From</label>
          <input id="from" type="date" value={filters.from} max={filters.to || todayLocal()} onChange={setFilter('from')} />
        </div>
        <div className="field inline">
          <label htmlFor="to">To</label>
          <input id="to" type="date" value={filters.to} min={filters.from} max={todayLocal()} onChange={setFilter('to')} />
        </div>
        <div className="field inline">
          <label htmlFor="slot-filter">Slot</label>
          <select id="slot-filter" value={filters.slot} onChange={setFilter('slot')}>
            <option value="">All slots</option>
            {SLOTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      {result && result.data.length === 0 && (
        <div className="empty-state glass">
          <p className="empty-title">No readings match.</p>
          <p className="muted">{filters.from || filters.to || filters.slot ? 'Try clearing the filters.' : 'Readings you add will be listed here.'}</p>
        </div>
      )}

      {result && result.data.length > 0 && (
        <table className="readings-table full glass-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Slot</th>
              <th scope="col">Value</th>
              <th scope="col">Status</th>
              <th scope="col">Note</th>
              {!readOnly && <th scope="col"><span className="visually-hidden">Actions</span></th>}
            </tr>
          </thead>
          <tbody key={`${page}-${filters.from}-${filters.to}-${filters.slot}`} className={`rows-${direction}`}>
            {result.data.map((r, i) =>
              editing?.id === r.id ? (
                <tr key={r.id} className="editing-row">
                  <td colSpan={6}>
                    <div className="row-edit">
                    <ReadingForm
                      initial={r}
                      onSubmit={async (values) => {
                        await api.updateReading(r.id, values);
                        setEditing(null);
                        load();
                      }}
                      onCancel={() => setEditing(null)}
                    />
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={r.id} className={`row-enter${removing === r.id ? ' row-leave' : ''}`} style={{ '--i': i }}>
                  <td>{formatDate(r.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td>{r.slotLabel}</td>
                  <td className="num">{r.value} mg/dl</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="note">{r.note}</td>
                  {!readOnly && (
                    <td className="row-actions">
                      <button className="btn btn-link" onClick={() => setEditing(r)}>
                        Edit
                      </button>
                      <button className="btn btn-link danger" onClick={() => remove(r)}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}

      <Pagination
        pagination={result?.pagination}
        onPage={(p) => {
          setDirection(p > page ? 'next' : 'prev');
          setPage(p);
        }}
      />
    </div>
  );
}
