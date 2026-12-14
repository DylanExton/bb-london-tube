import { device } from "@shared/device";

/** Stored values: a flat field_id → value map. */
export type SettingsValues = Record<string, unknown>;

/**
 * Reads the app's values from `GET /api/apps/settings`, or null if unavailable.
 * Apps can only read their settings; the firmware settings screen and the web UI write them.
 */
export async function loadValues(appId: string): Promise<SettingsValues | null> {
  try {
    const doc = await device.AppsSettingsGet({ app_id: appId });
    return doc.values;
  } catch {
    return null;
  }
}
