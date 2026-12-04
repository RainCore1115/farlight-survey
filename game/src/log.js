// FARLIGHT SURVEY — the survey log: a chronological journal of
// everything the expedition finds, warns about, and files.
// Entries carry their mission time in seconds; the renderer formats
// it as MM:SS. Kinds are fixed so the log panel can colour them.

export const LOG_KINDS = ['scan', 'cache', 'anomaly', 'warn', 'system', 'discovery'];

export class SurveyLog {
  constructor() {
    this.entries = [];
  }

  get count() {
    return this.entries.length;
  }

  // timeSec is mission seconds; kind is one of LOG_KINDS (anything
  // else is filed as 'system' rather than dropped).
  add(timeSec, kind, title, text) {
    const t = Math.max(0, Number(timeSec) || 0);
    const entry = {
      t,
      time: t,
      kind: LOG_KINDS.includes(kind) ? kind : 'system',
      title: String(title ?? ''),
      text: String(text ?? '')
    };
    this.entries.push(entry);
    return entry;
  }

  // The most recent n entries, oldest first (the order panels show).
  recent(n = 7) {
    const take = Math.max(0, Math.floor(n));
    if (take === 0) return [];
    return this.entries.slice(-take);
  }

  // The most recent n entries, newest first.
  latest(n = 7) {
    return this.recent(n).reverse();
  }

  clear() {
    this.entries.length = 0;
  }
}
