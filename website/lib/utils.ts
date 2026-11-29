import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names, letting later Tailwind classes win (shadcn/ui's helper). */
export function cn(...classValues: ClassValue[]): string {
  return twMerge(clsx(classValues));
}
