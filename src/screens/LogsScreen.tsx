import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { getAttendanceLogs } from '../storage/database';
import { checkAndSync } from '../sync/SyncManager';
import { useFocusEffect } from '@react-navigation/native';

export default function LogsScreen() {
  const [logs, setLogs] = useState<any[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadLogs = async () => {
    const data = await getAttendanceLogs();
    setLogs(data);
  };

  useFocusEffect(useCallback(() => { loadLogs(); }, []));

  const onRefresh = async () => {
    setRefreshing(true);
    await loadLogs();
    setRefreshing(false);
  };

  const handleSync = async () => {
    setSyncing(true);
    const result = await checkAndSync();
    setSyncing(false);
    Alert.alert('Sync Result', result.message);
    await loadLogs();
  };

  const unsynced = logs.filter(l => l.synced === 0).length;

  return (
    <View style={styles.container}>
      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statNum}>{logs.length}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
        <View style={styles.stat}>
          <Text style={[styles.statNum, { color: '#ff9800' }]}>{unsynced}</Text>
          <Text style={styles.statLabel}>Unsynced</Text>
        </View>
        <View style={styles.stat}>
          <Text style={[styles.statNum, { color: '#4caf50' }]}>{logs.length - unsynced}</Text>
          <Text style={styles.statLabel}>Synced</Text>
        </View>
      </View>

      <TouchableOpacity style={[styles.syncBtn, syncing && styles.btnDisabled]} onPress={handleSync} disabled={syncing}>
        {syncing
          ? <ActivityIndicator color="#fff" />
          : <Text style={styles.syncBtnText}>Sync to AWS & Purge Local</Text>}
      </TouchableOpacity>

      {logs.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyText}>No attendance records yet</Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={item => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          renderItem={({ item }) => (
            <View style={styles.logItem}>
              <View style={styles.logLeft}>
                <Text style={styles.logName}>{item.name}</Text>
                <Text style={styles.logId}>ID: {item.employee_id}</Text>
                <Text style={styles.logTime}>{new Date(item.timestamp).toLocaleString()}</Text>
              </View>
              <View style={[styles.badge, item.synced ? styles.badgeSynced : styles.badgePending]}>
                <Text style={styles.badgeText}>{item.synced ? 'Synced' : 'Pending'}</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  statsRow: { flexDirection: 'row', backgroundColor: '#1a237e', padding: 16 },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  statLabel: { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  syncBtn: {
    backgroundColor: '#00897b', margin: 16, padding: 14,
    borderRadius: 12, alignItems: 'center', elevation: 3,
  },
  btnDisabled: { backgroundColor: '#b0bec5' },
  syncBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: '#888', fontSize: 16 },
  logItem: {
    backgroundColor: '#fff', marginHorizontal: 16, marginVertical: 6,
    padding: 16, borderRadius: 12, flexDirection: 'row',
    alignItems: 'center', elevation: 2,
  },
  logLeft: { flex: 1 },
  logName: { fontSize: 16, fontWeight: '600', color: '#1a237e' },
  logId: { fontSize: 13, color: '#666', marginTop: 2 },
  logTime: { fontSize: 12, color: '#888', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeSynced: { backgroundColor: '#e8f5e9' },
  badgePending: { backgroundColor: '#fff3e0' },
  badgeText: { fontSize: 12, fontWeight: '600', color: '#333' },
});
