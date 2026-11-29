"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";

/** How far the light moves towards the pointer on each frame: small is smooth. */
const followFactor = 0.18;

type Point = { x: number; y: number };

/**
 * The footer wordmark's container: it tracks the pointer and writes its position to
 * --pointer-x and --pointer-y, which the spotlight layers use as the centre of their light
 * (app/global.css, `.wordmark-lit`). The light glides after the pointer; with reduced motion it
 * follows directly. Pointer moves only update CSS variables, never React state.
 */
export function WordmarkSpotlight({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const targetPoint = useRef<Point>({ x: 0, y: 0 });
  const currentPoint = useRef<Point | null>(null);
  const frameId = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (frameId.current !== null) {
        cancelAnimationFrame(frameId.current);
      }
    };
  }, []);

  function placeLight(point: Point) {
    containerRef.current?.style.setProperty("--pointer-x", `${point.x}px`);
    containerRef.current?.style.setProperty("--pointer-y", `${point.y}px`);
  }

  function glideTowardsPointer() {
    const current = currentPoint.current;
    if (!current) {
      frameId.current = null;
      return;
    }
    const target = targetPoint.current;
    current.x += (target.x - current.x) * followFactor;
    current.y += (target.y - current.y) * followFactor;
    placeLight(current);
    const isClose = Math.abs(target.x - current.x) < 0.5 && Math.abs(target.y - current.y) < 0.5;
    frameId.current = isClose ? null : requestAnimationFrame(glideTowardsPointer);
  }

  function moveLight(event: PointerEvent<HTMLDivElement>) {
    const container = containerRef.current;
    // Touch has no spotlight (app/global.css hides it there), so a finger moving does no work.
    if (!container || event.pointerType === "touch") {
      return;
    }
    const box = container.getBoundingClientRect();
    targetPoint.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    const isReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (currentPoint.current === null || isReducedMotion) {
      currentPoint.current = { ...targetPoint.current };
      placeLight(currentPoint.current);
    } else if (frameId.current === null) {
      frameId.current = requestAnimationFrame(glideTowardsPointer);
    }
  }

  function forgetPointer() {
    currentPoint.current = null;
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={moveLight}
      onPointerLeave={forgetPointer}
      className="wordmark relative overflow-hidden border-t [--pointer-x:50%] [--pointer-y:50%]"
    >
      {children}
    </div>
  );
}
