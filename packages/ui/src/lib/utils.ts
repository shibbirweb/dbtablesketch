// Shared helpers for the shadcn-svelte components (MIT, https://shadcn-svelte.com).
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names and lets later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export type WithoutChild<Props> = Props extends { child?: unknown } ? Omit<Props, "child"> : Props;
export type WithoutChildren<Props> = Props extends { children?: unknown }
  ? Omit<Props, "children">
  : Props;
export type WithoutChildrenOrChild<Props> = WithoutChildren<WithoutChild<Props>>;
export type WithElementRef<Props, Element extends HTMLElement = HTMLElement> = Props & {
  ref?: Element | null;
};
