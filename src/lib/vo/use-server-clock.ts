"use client";

// ============================================
// The server's clock, on this screen
// ============================================
// A spin starts at a server time, and every screen has to agree on when that
// is, whatever its own clock says. This asks the server for the time once per
// tab (a few round trips, keeping the quickest, which is the most accurate),
// and gives back how far this device's clock is off.

import { useEffect, useState } from "react";
import { serverNow } from "@/lib/vo/actions/spins";

let offsetPromise: Promise<number> | null = null;

async function measure(): Promise<number> {
  let best = { rtt: Infinity, offset: 0 };
  for (let i = 0; i < 3; i++) {
    const sent = Date.now();
    const server = await serverNow();
    const received = Date.now();
    const rtt = received - sent;
    if (rtt < best.rtt) best = { rtt, offset: server - (sent + rtt / 2) };
  }
  return best.offset;
}

/** Milliseconds to add to Date.now() to get the server's time. */
export function useClockOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    let live = true;
    offsetPromise ??= measure().catch(() => {
      offsetPromise = null;
      return 0;
    });
    offsetPromise.then((o) => {
      if (live) setOffset(o);
    });
    return () => {
      live = false;
    };
  }, []);
  return offset;
}

/**
 * The server's time now. Re-renders every animation frame until `until`
 * (a server time, e.g. when a spin lands), and four times a second after
 * that, which is enough to notice the next spin starting.
 */
export function useServerNow(until: number | null): number {
  const offset = useClockOffset();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (until !== null && t + offset < until + 50) frame = requestAnimationFrame(tick);
      else timer = setTimeout(tick, 250);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [until, offset]);
  return now + offset;
}
