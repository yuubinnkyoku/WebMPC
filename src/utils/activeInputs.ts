export class ActiveInputs<T> {
  private readonly active = new Map<string, T>();

  hold(key: string, value: T): T | undefined {
    const previous = this.active.get(key);
    this.active.set(key, value);
    return previous;
  }

  release(key: string): T | undefined {
    const value = this.active.get(key);
    this.active.delete(key);
    return value;
  }

  /** Every held value whose key carries this note, for a note-off on any channel. */
  releaseMatching(predicate: (key: string) => boolean): T[] {
    const released: T[] = [];
    for (const [key, value] of [...this.active]) {
      if (!predicate(key)) continue;
      this.active.delete(key);
      released.push(value);
    }
    return released;
  }

  drain(): T[] {
    const values = Array.from(this.active.values());
    this.active.clear();
    return values;
  }
}
