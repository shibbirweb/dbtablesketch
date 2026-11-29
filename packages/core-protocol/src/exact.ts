/**
 * `true` only when the two unions have exactly the same members; otherwise `never`, so
 * assigning `true` fails to compile. Used to keep runtime name lists and type maps in step.
 */
export type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
