const queues = new Map<string, { tail: Promise<void>; pending: number }>();

// One Node process owns storage. All drive deletion and Files access uses this queue.
export const withDriveLock = async <T>(
  driveId: string,
  action: () => Promise<T>,
): Promise<T> => {
  const queue = queues.get(driveId) ?? { tail: Promise.resolve(), pending: 0 };
  if (queue.pending >= 32) {
    throw new Error("Drive operation queue is full");
  }
  queues.set(driveId, queue);
  const previous = queue.tail;
  let release = () => {};
  queue.tail = new Promise<void>((resolve) => {
    release = resolve;
  });
  queue.pending++;
  await previous;
  try {
    return await action();
  } finally {
    release();
    queue.pending--;
    if (queue.pending === 0) {
      queues.delete(driveId);
    }
  }
};
