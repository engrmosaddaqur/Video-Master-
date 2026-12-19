/**
 * Bounded Least-Recently-Used cache to keep memory steady on Android & large 20-50+ photo projects.
 */
export class LRUMediaCache<T> {
  private readonly maxEntries: number;
  private readonly map = new Map<string, T>();
  private readonly onEvict?: (key: string, value: T) => void;

  constructor(maxEntries = 48, onEvict?: (key: string, value: T) => void) {
    this.maxEntries = Math.max(1, maxEntries);
    this.onEvict = onEvict;
  }

  get(key: string): T | undefined {
    const val = this.map.get(key);
    if (val === undefined) return undefined;
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, value: T): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, value);
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestVal = this.map.get(oldestKey)!;
      this.map.delete(oldestKey);
      this.onEvict?.(oldestKey, oldestVal);
    }
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  delete(key: string): void {
    const val = this.map.get(key);
    if (val !== undefined) {
      this.map.delete(key);
      this.onEvict?.(key, val);
    }
  }

  clear(): void {
    if (this.onEvict) {
      for (const [k, v] of this.map.entries()) {
        this.onEvict(k, v);
      }
    }
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}
