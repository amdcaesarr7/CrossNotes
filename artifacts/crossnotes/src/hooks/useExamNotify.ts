import { useEffect } from 'react';
import { useExam } from '@/contexts/ExamContext';
import { EXAM_TIMETABLE, filterEntries } from '@/data/examTimetable';
import { maybeShowExamNotice } from '@/lib/examNotify';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/** Checks while the app is open or resumed; cadence and quiet hours live in examNotify. */
export function useExamNotify() {
  const { prefs } = useExam();

  useEffect(() => {
    // Before onboarding the language papers are filtered out, so the "next paper" would be wrong.
    if (!prefs.firstLang) return;
    const entries = filterEntries(EXAM_TIMETABLE, prefs.firstLang, prefs.secondLang);
    const run = () => maybeShowExamNotice(entries);
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    run();
    const id = window.setInterval(run, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [prefs.firstLang, prefs.secondLang]);
}
