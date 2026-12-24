import { describe, expect, it, vi } from 'vitest';
import { DraftSaveQueue } from '../../apps/mobile/src/draft-save-queue';

describe('synthetic draft save queue', () => {
  it('coalesces a burst, and flushes the latest value on navigation', async () => {
    const save = vi.fn(async () => {});
    const queue = new DraftSaveQueue(save, 5000);
    queue.schedule('1');
    queue.schedule('12');
    queue.schedule('12.3');
    queue.schedule('12.34');
    expect(save).not.toHaveBeenCalled();
    expect(await queue.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('12.34');
  });
  it('retains a failed draft for retry', async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error('disk'))
      .mockResolvedValueOnce(undefined);
    const queue = new DraftSaveQueue<string>(save, 5000);
    queue.schedule('saved intent');
    expect(await queue.flush()).toBe(false);
    expect(await queue.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('saved intent');
  });
  it('does not restore an older failed draft over a newer queued draft', async () => {
    let rejectFirst: (reason?: unknown) => void = () => {};
    const save = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValue(undefined);
    const queue = new DraftSaveQueue<string>(save, 5000);
    queue.schedule('old');
    const first = queue.flush();
    await Promise.resolve();
    queue.schedule('new');
    const second = queue.flush();
    rejectFirst(new Error('disk'));
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(await queue.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('new');
  });
  it('does not submit a disposed account queue after switching', async () => {
    const save = vi.fn(async () => {});
    const queue = new DraftSaveQueue<string>(save, 5000);
    queue.schedule('synthetic account A');
    queue.dispose();
    expect(await queue.flush()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
});
