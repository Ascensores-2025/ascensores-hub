export function createDebouncedCall<T>(
  callback: (value: T) => void,
  delayMs: number,
  schedule: typeof setTimeout = setTimeout,
  cancel: typeof clearTimeout = clearTimeout,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const call = (value: T) => {
    if (timer !== undefined) cancel(timer);
    timer = schedule(() => { timer = undefined; callback(value); }, delayMs);
  };
  call.cancel = () => {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
  };
  return call;
}

export function createLatestRequestGuard() {
  let generation = 0;
  return {
    begin: () => ++generation,
    isCurrent: (request: number) => request === generation,
  };
}
