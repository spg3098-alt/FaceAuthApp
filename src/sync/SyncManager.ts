import * as Network from 'expo-network';
import { getUnsyncedLogs, markSynced, purgesynced } from '../storage/database';

const AWS_ENDPOINT = 'https://your-api-gateway.amazonaws.com/prod/attendance';

export async function checkAndSync(): Promise<{ synced: number; message: string }> {
  const networkState = await Network.getNetworkStateAsync();
  if (!networkState.isConnected || !networkState.isInternetReachable) {
    return { synced: 0, message: 'Offline — data queued locally' };
  }

  const unsyncedLogs = await getUnsyncedLogs();
  if (unsyncedLogs.length === 0) {
    return { synced: 0, message: 'Nothing to sync' };
  }

  try {
    const response = await fetch(AWS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: unsyncedLogs }),
    });

    if (response.ok) {
      const ids = unsyncedLogs.map((r: any) => r.id);
      await markSynced(ids);
      await purgesynced();
      return { synced: unsyncedLogs.length, message: `Synced ${unsyncedLogs.length} records to AWS and purged local copies` };
    } else {
      return { synced: 0, message: 'Sync failed — server error. Data retained locally.' };
    }
  } catch (_) {
    return { synced: 0, message: 'Sync failed — network error. Data retained locally.' };
  }
}

export async function isOnline(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return !!(state.isConnected && state.isInternetReachable);
}
