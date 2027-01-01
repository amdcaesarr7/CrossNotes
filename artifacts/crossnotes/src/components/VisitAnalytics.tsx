import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';

type Visit = { id: string; day: string; visitor: string; name: string; count: number; lastSeen?: { toDate(): Date } };

export default function VisitAnalytics() {
  const [rows, setRows] = useState<Visit[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!db) { setError(true); return; }
    return onSnapshot(
      query(collection(db, 'visits'), orderBy('lastSeen', 'desc'), limit(500)),
      (snap) => { setError(false); setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Visit)); },
      () => setError(true),
    );
  }, []);

  const today = new Date().toLocaleDateString('en-CA');
  const todayRows = rows.filter((r) => r.day === today);
  const total = (list: Visit[]) => list.reduce((sum, r) => sum + (r.count || 0), 0);

  return (
    <section className="clay-card p-4 mb-4" aria-label="Visit analytics">
      <h2 className="text-lg font-black mb-2">Visits</h2>
      {error ? (
        <p className="text-sm">No access. Sign in with the admin account and check the Firestore rules.</p>
      ) : (
        <>
          <p className="text-sm mb-3">
            Today: <strong>{total(todayRows)}</strong> visits from <strong>{todayRows.length}</strong> visitors.
            {' '}Recent total: <strong>{total(rows)}</strong> visits, <strong>{new Set(rows.map((r) => r.visitor)).size}</strong> visitors.
          </p>
          <div className="overflow-auto" style={{ maxHeight: 320 }}>
            <table className="w-full text-sm text-left">
              <thead><tr><th>Name</th><th>ID</th><th>Visits</th><th>Last seen</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="pr-3">{r.name}</td>
                    <td className="pr-3" title={r.visitor}>{r.visitor.slice(0, 14)}</td>
                    <td className="pr-3">{r.count}</td>
                    <td>{r.lastSeen?.toDate().toLocaleString() ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
