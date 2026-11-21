const MAX_OPERATIONS_PER_DRIVE = 32;
const queues = new Map<
  string,
  { lastCompletion: Promise<void>; operationCount: number }
>();

// Очередь хранится в одном процессе и обслуживает файлы и удаление диска.
export const withDriveLock = async <T>(
  driveId: string,
  action: () => Promise<T>,
): Promise<T> => {
  const queue = queues.get(driveId) ?? {
    lastCompletion: Promise.resolve(),
    operationCount: 0,
  };

  if (queue.operationCount >= MAX_OPERATIONS_PER_DRIVE) {
    throw new Error("Drive operation queue is full");
  }

  let finishOperation = () => {};
  const previousCompletion = queue.lastCompletion;

  // Следующая операция будет ждать завершения текущей.
  queue.lastCompletion = new Promise<void>((resolve) => {
    finishOperation = resolve;
  });
  queue.operationCount++;
  queues.set(driveId, queue);

  await previousCompletion;

  try {
    return await action();
  } finally {
    finishOperation();
    queue.operationCount--;
    if (queue.operationCount === 0) {
      queues.delete(driveId);
    }
  }
};
