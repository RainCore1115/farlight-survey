// Chronological survey journal. Valid entry kinds: scan, cache, anomaly, warn, system, discovery.

export const LOG_KINDS = ['scan', 'cache', 'anomaly', 'warn', 'system', 'discovery'];

// Internal alias with a clearer name; keeps the exported constant unchanged.
const VALID_LOG_KINDS = LOG_KINDS;

export class SurveyLog {
  constructor() {
    this.entries = [];
    this.nextId = 1;
  }

  get count() {
    return this.entries.length;
  }

  add(timeSec, kind, title, text) {
    const entry = {
      id: this.nextId,
      time: Math.max(0, Number(timeSec) || 0),
      kind: VALID_LOG_KINDS.includes(kind) ? kind : 'system',
      title: String(title ?? ''),
      text: String(text ?? '')
    };
    this.nextId += 1;
    this.entries.push(entry);
    return entry;
  }

  // Return the most recent n entries, oldest first.
  recent(n = 7) {
    const take = Math.max(0, Math.floor(n));
    if (take === 0) return [];
    return this.entries.slice(-take);
  }

  // Return the most recent n entries, newest first.
  latest(n = 7) {
    return this.recent(n).reverse();
  }

  clear() {
    this.entries.length = 0;
    this.nextId = 1;
  }
}
