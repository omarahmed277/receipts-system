/** Debounces uncommitted full drafts. A completed save is the only durable acknowledgement. */
export class DraftSaveQueue<T> {
  private pending: { value: T; generation: number } | undefined;
  private generation = 0;
  private disposed = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<boolean> = Promise.resolve(true);
  constructor(
    private readonly save: (value: T) => Promise<void>,
    private readonly delay = 600,
  ) {}
  schedule(value: T): void {
    if (this.disposed) throw new Error('Queue disposed');
    this.pending = { value, generation: ++this.generation };
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush();
    }, this.delay);
  }
  flush(): Promise<boolean> {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    const item = this.pending;
    if (item === undefined) return this.running;
    this.pending = undefined;
    this.running = this.running.then(async () => {
      if (this.disposed) return false;
      try {
        await this.save(item.value);
        return true;
      } catch {
        if (this.generation === item.generation && this.pending === undefined)
          this.pending = item;
        return false;
      }
    });
    return this.running;
  }
  dispose(): void {
    this.disposed = true;
    this.pending = undefined;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
