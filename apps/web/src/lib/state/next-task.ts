/** Resolves in a task of its own, so that what ran before it and what runs after are two. */
export function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
