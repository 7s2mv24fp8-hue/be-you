/**
 * BeYou Studio — Max Knowledge Engine
 * Searches the 7,000+ DAW/FL Studio/Mixing CoT dataset (/data/max_knowledge.json)
 * using IDF-weighted keyword matching cleanly in-browser.
 */

export class MaxKnowledgeEngine {
  constructor() {
    this.entries = [];
    this.index = {};
    this.loaded = false;
    this._loadingPromise = null;
  }

  async load() {
    if (this.loaded) return true;
    if (this._loadingPromise) return this._loadingPromise;

    this._loadingPromise = (async () => {
      try {
        const res = await fetch('/data/max_knowledge.json');
        if (!res.ok) return false;
        const data = await res.json();
        this.entries = Array.isArray(data.entries) ? data.entries : [];
        this.index = data.index && typeof data.index === 'object' ? data.index : {};
        this.loaded = this.entries.length > 0;
        return this.loaded;
      } catch (_) {
        this._loadingPromise = null;
        return false;
      }
    })();

    return this._loadingPromise;
  }

  _tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9#+\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
  }

  search(query, topK = 2) {
    if (!this.loaded || !this.entries.length) return [];
    const words = this._tokenize(query);
    if (!words.length) return [];

    const scores = new Map();
    const total = this.entries.length;

    words.forEach((word) => {
      const list = this.index[word];
      if (!Array.isArray(list) || !list.length) return;
      const idf = Math.log(total / (list.length + 1)) + 0.5;
      list.forEach((idx) => {
        scores.set(idx, (scores.get(idx) || 0) + idf);
      });
    });

    const ranked = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, topK)
      .map(([idx, score]) => {
        const item = this.entries[idx];
        return {
          question: item?.q || '',
          answer: item?.a || '',
          topic: item?.t || 'Studio',
          score,
        };
      })
      .filter((r) => r.answer);

    return ranked;
  }
}
