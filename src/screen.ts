import { device } from "@shared/device";
import { APP, report } from "./app";
import type { Frame } from "./views.ts";

type Job = { kind: "frame"; frame: Frame } | { kind: "clear" };

/** What is on the screen now, by element id, serialised to compare. */
let drawn = new Map<string, string>();
let pending: Job | null = null;
let busy = false;

/**
 * Queues a frame. At most one display request is in flight; a newer frame replaces one still waiting.
 * Only elements that changed are sent, and elements missing from the new frame are cleared.
 */
export function show(frame: Frame): void {
  pending = { kind: "frame", frame };
  if (!busy) void flush();
}

/** Clears everything the app drew; resolves once the request has settled. */
export function clearAll(): Promise<void> {
  pending = { kind: "clear" };
  if (!busy) return flush();
  return new Promise((resolve) => {
    const wait = () => (busy ? setTimeout(wait, 20) : resolve());
    wait();
  });
}

async function flush(): Promise<void> {
  busy = true;
  try {
    while (pending) {
      const job = pending;
      pending = null;
      try {
        if (job.kind === "clear") {
          await device.DisplayClear({ application_name: APP });
          drawn = new Map();
          continue;
        }
        const next = new Map(job.frame.map((e) => [e.id, JSON.stringify(e)]));
        try {
          const stale = [...drawn.keys()].filter((id) => !next.has(id));
          const changed = job.frame.filter((e) => drawn.get(e.id) !== next.get(e.id));
          // Draw before clearing so switching screens never shows an empty moment.
          if (changed.length > 0) await device.DisplayDraw({ application_name: APP, priority: 50, elements: changed });
          if (stale.length > 0) await device.DisplayClear({ application_name: APP, element_ids: stale });
          drawn = next;
        } catch (err) {
          // The screen state is unknown now: next time resend every element and clear any that may be left over.
          drawn = new Map([...drawn.keys(), ...next.keys()].map((id) => [id, ""]));
          report(err);
        }
      } catch (err) {
        report(err);
      }
    }
  } finally {
    busy = false;
  }
}
