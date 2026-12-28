import { useEffect } from 'react';
import { doc, runTransaction, arrayUnion } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { computeXpAndStreak, type UserProfile } from './useFirestore';

/** Awards XP once per key per day, up to a daily cap. */
export async function awardCapped(uid: string, bucket: 'mapXp' | 'vaultXp', key: string, xp: number, cap: number) {
  if (!db) return 0;
  const userRef = doc(db, 'users', uid), lbRef = doc(db, 'leaderboard', uid);
  return runTransaction(db, async (tx) => {
    const profile = ((await tx.get(userRef)).data() ?? null) as (UserProfile & Record<string, any>) | null;
    const day = new Date().toDateString();
    const old = profile?.[bucket]?.day === day ? profile[bucket] : { day, total: 0, keys: [] };
    if (old.keys.includes(key) || old.total + xp > cap) return 0;
    const { userPatch, lbPatch, result } = computeXpAndStreak(profile, xp);
    tx.set(userRef, { ...userPatch, [bucket]: { day, total: old.total + xp, keys: [...old.keys, key] },
      ...(bucket === 'mapXp' ? { mapSolved: arrayUnion(key) } : {}) }, { merge: true });
    tx.set(lbRef, lbPatch, { merge: true });
    return result.xp;
  });
}

let seconds = 0;
/** 5 XP for every 5 visible minutes in the vault, at most 60 XP a day. */
export function useVaultXp() {
  const uid = useAuth().user?.uid;
  useEffect(() => {
    if (!uid) return;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible' || (seconds += 15) < 300) return;
      seconds = 0;
      awardCapped(uid, 'vaultXp', String(Math.floor(Date.now() / 300000)), 5, 60)
        .then((n) => n && toast.success(`+${n} XP for vault study time`)).catch(() => {});
    }, 15000);
    return () => clearInterval(t);
  }, [uid]);
}
