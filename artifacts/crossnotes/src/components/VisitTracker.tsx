import { useEffect } from 'react';
import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';

/** Records one visit per browser session and user, grouped by day. */
export default function VisitTracker() {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || !db) return;
    try {
      let guest = localStorage.getItem('cn-visitor');
      if (!guest) {
        guest = `guest-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('cn-visitor', guest);
      }
      const id = user?.uid ?? guest;
      const day = new Date().toLocaleDateString('en-CA');
      const flag = `cn-visit-${day}-${id}`;
      if (sessionStorage.getItem(flag)) return;
      sessionStorage.setItem(flag, '1');
      void setDoc(doc(db, 'visits', `${day}_${id}`), {
        day,
        visitor: id,
        uid: user?.uid ?? null,
        name: (user?.displayName ?? 'Guest').slice(0, 60),
        count: increment(1),
        lastSeen: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch { /* storage blocked: skip analytics */ }
  }, [user?.uid, loading]);

  return null;
}
