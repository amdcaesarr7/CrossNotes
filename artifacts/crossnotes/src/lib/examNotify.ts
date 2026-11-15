/**
 * Opt-in exam countdown notifications (Mew, Hinglish).
 *
 * Honest limits: this is a PWA, so notifications are raised while the app is
 * open or resumed. The browser cannot tick a notification every second, so the
 * text states days left at the moment it is shown. The only way to stop it is
 * the Settings toggle (or revoking the notification permission in the browser).
 *
 * To avoid fatigue the cadence follows the exam distance: rare when far,
 * daily in the final week. Nothing fires between 21:00 and 07:00.
 */
import { examStartIST, type ExamEntry } from '../data/examTimetable';
import { pickExamLine, type ExamTier } from './mewNotifyLines';
import { isNotificationSupported, showMewNotice } from './notifications';

const PREF_KEY = 'cn-exam-notify-enabled';
const LAST_DAY_KEY = 'cn-exam-notify-last-day';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const TIER_COOLDOWN_DAYS: Record<ExamTier, number> = {
  far: 5,
  mid: 3,
  close: 2,
  'final-week': 1,
  tomorrow: 1,
  today: 1,
};

export interface ExamNoticePlan {
  tier: ExamTier;
  days: number;
  entry: ExamEntry;
}

/** Whole IST calendar days since the epoch. */
export function istDayNumber(date: Date): number {
  return Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS);
}

export function examTier(days: number): ExamTier {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days <= 6) return 'final-week';
  if (days <= 20) return 'close';
  if (days <= 60) return 'mid';
  return 'far';
}

/** The next paper that has not started yet, with its tier. Null once boards are over. */
export function planExamNotice(entries: ExamEntry[], now: Date = new Date()): ExamNoticePlan | null {
  const upcoming = entries
    .filter((entry) => examStartIST(entry).getTime() > now.getTime())
    .sort((a, b) => examStartIST(a).getTime() - examStartIST(b).getTime());
  const entry = upcoming[0];
  if (!entry) return null;
  const days = istDayNumber(examStartIST(entry)) - istDayNumber(now);
  return { tier: examTier(days), days, entry };
}

export function inQuietHours(now: Date): boolean {
  const hour = now.getHours();
  return hour < 7 || hour >= 21;
}

export function isDue(lastDay: number | null, tier: ExamTier, now: Date): boolean {
  if (lastDay === null) return true;
  return istDayNumber(now) - lastDay >= TIER_COOLDOWN_DAYS[tier];
}

export function isExamNotifyEnabled(): boolean {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return false;
  try {
    return localStorage.getItem(PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setExamNotifyEnabled(value: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, value ? 'true' : 'false');
  } catch {
    /* preference will not persist */
  }
}

/** Must be called from a user gesture (a tap on the Settings toggle). */
export async function requestExamNotifyPermission(): Promise<'granted' | 'denied' | 'dismissed' | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const permission =
      Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission === 'granted') {
      setExamNotifyEnabled(true);
      return 'granted';
    }
    return permission === 'denied' ? 'denied' : 'dismissed';
  } catch {
    return 'denied';
  }
}

function readLastDay(): number | null {
  try {
    const raw = localStorage.getItem(LAST_DAY_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function maybeShowExamNotice(entries: ExamEntry[], now: Date = new Date()): void {
  if (!isExamNotifyEnabled() || inQuietHours(now)) return;
  const plan = planExamNotice(entries, now);
  if (!plan || !isDue(readLastDay(), plan.tier, now)) return;

  const line = pickExamLine(plan.tier, {
    days: plan.days,
    subject: plan.entry.label,
    time: plan.entry.startTime,
  });
  void showMewNotice({ title: line.title, body: line.body, tag: 'cn-exam-countdown', url: '/exam' }).then((shown) => {
    if (!shown) return;
    try {
      localStorage.setItem(LAST_DAY_KEY, String(istDayNumber(now)));
    } catch {
      /* worst case: one extra notification tomorrow */
    }
  });
}
