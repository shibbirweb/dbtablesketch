// Temporary, to name what a long task does (#1079): the work as a measure in the browser's traces.
export function measured<Result>(name: string, work: () => Result): Result {
  const startedAt = performance.now();
  try {
    return work();
  } finally {
    performance.measure(`measured ${name}`, { start: startedAt, end: performance.now() });
  }
}
