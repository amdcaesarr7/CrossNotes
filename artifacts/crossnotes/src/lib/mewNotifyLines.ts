/**
 * Mew notification copy (Hinglish, cute, lightly sarcastic).
 *
 * Rules: ASCII only (no emoji; kaomoji must be plain ASCII), short words,
 * Mew teases but never scolds or shames. Pressure comes from Mew being
 * adorably worried, not from the student being made to feel bad.
 *
 * Tokens: {days}, {subject}, {time}.
 */

export interface MewLine {
  title: string;
  body: string;
}

export type MewLineKind = 'streak' | 'long-absence' | 'social-detour';
export type ExamTier = 'far' | 'mid' | 'close' | 'final-week' | 'tomorrow' | 'today';

export interface LineContext {
  days?: number;
  subject?: string;
  time?: string;
}

export const MEW_LINES: Record<MewLineKind, readonly MewLine[]> = {
  streak: [
    { title: 'Mew yaad dila rahi hai (^_^)', body: 'Yaarr aaj padhayi hui kya? Sirf 2 minute ka kaam hai, streak ro padegi warna.' },
    { title: 'Aaj ka irada kya hai? (o_o)', body: 'Padhne ka irada hai ya nahi hai, bolo na. Mew pura din wait kar rahi hai.' },
    { title: 'Streak ki tabiyat theek nahi (T_T)', body: 'Usko bachane ke liye bas ek quiz chahiye. Tum hero ban jao, please?' },
    { title: 'Kal se start karenge? (-_-)', body: 'Ye line tumne kal bhi boli thi. Aaj hi kar lo, Mew taali bajayegi.' },
    { title: 'Mew ki chhoti si request', body: 'Notes khol lo, bas khol lo. Baaki ka kaam apne aap ho jayega (>_<)' },
  ],
  'long-absence': [
    { title: 'Mew ko laga tum kho gaye (T_T)', body: 'Itne din ho gaye! Notes bhi soch rahe hain ki breakup ho gaya. Ek chapter kholo na?' },
    { title: 'Oye, Mew yaad hai? (o_o)', body: 'Hum wohi hain jo tumhe exam se bachate hain. Ek chhota sa quiz, deal?' },
    { title: 'Notes tumhe miss kar rahe hain', body: 'Dhool jam rahi hai yaarr. Aaj sirf 5 minute, phir jo marzi karo.' },
  ],
  'social-detour': [
    { title: 'App shant ho gayi (-_-)', body: 'Reels ka chakkar tha kya? Koi nahi, notes yahin hain. Bas wapas aa jao.' },
    { title: 'Scroll karte karte kahan nikal gaye?', body: 'Ek baar wapas aa jao, Mew kisi ko nahi batayegi (^_^)' },
    { title: 'Oye, bas 2 minute!', body: 'Phone haath me hai hi, toh CrossNotes bhi khol lo na. Thank you!' },
  ],
};

export const EXAM_LINES: Record<ExamTier, readonly MewLine[]> = {
  far: [
    { title: 'boards ke liye only {days} days baaki', body: 'din kaha jaayenge pata vi ni chalega twinn padhlooww abhi seyy.' },
    { title: '{subject} ke liyee {days} din hai :(', body: 'Door lag raha hai na? Mukesh ko bacha loo.ehehe ywr joke ni PADHO schi' },
  ],
  mid: [
    { title: '{days} din, bas itne hi! (o_o)', body: '{subject} pehla exam haii! ho gaya padhke? ywrr dekhnese kuchni hotaa agr kuch hota tow aaj mew ke paas vi persian billauti hoti' },
    { title: 'Mew ki pyaari si warning', body: '{subject} ko {days} din baaki hain. Aaj ka revision kar liya ya kal pe daal diya?' },
  ],
  close: [
    { title: 'Sirf {days} din! Mew ghabra gayi (>_<)', body: '{subject} paas hai. Ghabrana nahi hai, bas roz padhna hai. Aaj ka chapter kholo.' },
    { title: '{subject} aa raha hai, {days} din', body: 'Ab kal se wali line band. Aaj se. Mew saath me hai.' },
  ],
  'final-week': [
    { title: '{days} din baaki.. tera abh padhunga kb aayegaa', body: '{subject} ke liye revision shuru.mew ne itne mehnat se vault bhari haii usee karooo!' },
    { title: 'Aakhri hafta! (^o^)/', body: 'abhi nhi padha na tow mew 4 logo ke saath marks pr hasegi. {subject} sirf {days} din door hai.' },
  ],
  tomorrow: [
    { title: 'Kal {subject} ywrr! (>_<)', body: 'revision karle ya firr mew bed ke neeche aake daraegi.. sachii. and ha paper faadke aana .' },
    { title: 'Kal ka paper, aaj ki neend', body: '{subject} kal hai. but haa bhaii raat ko tow nini lelenaa nhi tow subha exam me memes likhke aayega.' },
  ],
  today: [
    { title: 'Aaj {subject} hai! All the best ', body: 'Paper {time} se hai. Hall ticket, pen, pani. andd ha phaad ke aana kuch mat chodhna sab chodna ' },
    { title: 'Mew ki taraf se All the best', body: '{subject} aaj hai. Pehle poora paper padhna, phir likhna. Tum kar logey! hena? niraash kiyana tow dekhlena katti' },
  ],
};

export const EXAM_NOTIFY_SETTINGS = {
  title: 'Mew ke exam reminders',
  hintOff: 'Boards ka countdown Mew kabhi kabhi yaad dilayegi. Yahin se band bhi kar sakte ho.',
  hintOn: 'Chalu hai. Band karna ho toh yahin se karo.',
  hintDenied: 'Browser ne notifications block kar rakhi hain. Browser settings me allow karo.',
  hintUnsupported: 'Is browser me notifications nahi chalti.',
} as const;

/** Picks a random index that differs from the previous one when possible. */
export function pickIndex(length: number, last: number | null, rand: () => number = Math.random): number {
  if (length <= 1) return 0;
  let next = Math.min(length - 1, Math.floor(rand() * length));
  if (next === last) next = (next + 1) % length;
  return next;
}

export function fillLine(line: MewLine, ctx: LineContext = {}): MewLine {
  const fill = (text: string) =>
    text
      .replace(/\{days\}/g, String(ctx.days ?? ''))
      .replace(/\{subject\}/g, ctx.subject ?? 'paper')
      .replace(/\{time\}/g, ctx.time ?? '');
  return { title: fill(line.title).trim(), body: fill(line.body).trim() };
}

function rotate(storeKey: string, pool: readonly MewLine[], ctx: LineContext): MewLine {
  let last: number | null = null;
  try {
    const raw = localStorage.getItem(storeKey);
    last = raw === null ? null : Number(raw);
  } catch {
    /* rotation is cosmetic */
  }
  const index = pickIndex(pool.length, Number.isFinite(last) ? last : null);
  try {
    localStorage.setItem(storeKey, String(index));
  } catch {
    /* rotation is cosmetic */
  }
  return fillLine(pool[index], ctx);
}

export function pickMewLine(kind: MewLineKind): MewLine {
  return rotate(`cn-mew-line-${kind}`, MEW_LINES[kind], {});
}

export function pickExamLine(tier: ExamTier, ctx: LineContext): MewLine {
  return rotate(`cn-mew-line-exam-${tier}`, EXAM_LINES[tier], ctx);
}
