import { getDB } from '../db';
import type { DeviceConfig } from '../types';

/**
 * Reads the single DeviceConfig record from the `device_config` store.
 * Returns `undefined` when no record has been saved yet (first launch).
 */
export async function getDeviceConfig(): Promise<DeviceConfig | undefined> {
  const db = await getDB();
  const all = await db.getAll('device_config');
  return all[0];
}

/**
 * Persists a DeviceConfig to the `device_config` store using `put`.
 * Overwrites any existing record (there is at most one row in the store).
 * UUID v4 generation is the caller's responsibility.
 */
export async function saveDeviceConfig(config: DeviceConfig): Promise<void> {
  const db = await getDB();
  await db.put('device_config', config);
}
