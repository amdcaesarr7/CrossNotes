import { describe, expect, it } from 'vitest';
import { EXAM_TIMETABLE } from '../data/examTimetable';
import { EXAM_LINES, MEW_LINES, fillLine, pickIndex } from './mewNotifyLines';
import { examTier, inQuietHours, isDue, istDayNumber, planExamNotice } from './examNotify';

const ist = (iso: string) => new Date(`${iso}+05:30`);

describe('exam notice planning', () => {
  it('maps day distance to tiers', () => {
    expect([0, 1, 2, 6, 7, 20, 21, 60, 61].map(examTier)).toEqual([
      'today', 'tomorrow', 'final-week', 'final-week', 'close', 'close', 'mid', 'mid', 'far',
    ]);
  });

  it('counts IST calendar days across midnight', () => {
    expect(istDayNumber(ist('2027-02-16T00:10:00')) - istDayNumber(ist('2027-02-15T23:50:00'))).toBe(1);
  });

  it('plans the next paper and skips papers already started', () => {
    const plan = planExamNotice(EXAM_TIMETABLE, ist('2027-02-15T12:00:00'));
    expect(plan?.entry.id).toBe('lang-second-a');
    expect(plan?.days).toBe(3);
  });

  it('returns null after the last paper', () => {
    expect(planExamNotice(EXAM_TIMETABLE, ist('2027-03-16T09:00:00'))).toBeNull();
  });

  it('respects quiet hours and cooldowns', () => {
    expect(inQuietHours(new Date(2027, 1, 20, 22, 0))).toBe(true);
    expect(inQuietHours(new Date(2027, 1, 20, 9, 0))).toBe(false);
    const now = ist('2027-01-10T10:00:00');
    expect(isDue(istDayNumber(now) - 2, 'far', now)).toBe(false);
    expect(isDue(istDayNumber(now) - 5, 'far', now)).toBe(true);
    expect(isDue(null, 'far', now)).toBe(true);
  });
});

describe('mew lines', () => {
  const all = [...Object.values(MEW_LINES), ...Object.values(EXAM_LINES)].flat();

  it('are ASCII only (no emoji)', () => {
    for (const line of all) expect(`${line.title}${line.body}`).toMatch(/^[\x20-\x7E]+$/);
  });

  it('fill every token', () => {
    for (const line of all) {
      const out = fillLine(line, { days: 3, subject: 'Maths', time: '11:00' });
      expect(`${out.title}${out.body}`).not.toMatch(/[{}]/);
    }
  });

  it('never repeats the previous line back to back', () => {
    for (let last = 0; last < 3; last++) expect(pickIndex(3, last, () => last / 3)).not.toBe(last);
  });
});

describe('copy cleanup', () => {
  it('trims stray spaces after filling', () => {
    const out = fillLine({ title: 'Aaj {subject} hai! ', body: 'ok ' }, { subject: 'Maths' });
    expect(out).toEqual({ title: 'Aaj Maths hai!', body: 'ok' });
  });
});
