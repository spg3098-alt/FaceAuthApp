import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── SQLite (mobile) ──────────────────────────────────────────────
let _db: SQLite.SQLiteDatabase | null = null;

async function getSQLiteDB() {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync('faceauth.db');
  // Split into separate execAsync calls — multi-statement execAsync is unreliable on Android
  await _db.execAsync(
    `CREATE TABLE IF NOT EXISTS faces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      embedding TEXT NOT NULL,
      registered_at TEXT NOT NULL
    );`
  );
  await _db.execAsync(
    `CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL,
      name TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      synced INTEGER DEFAULT 0
    );`
  );
  return _db;
}

// ── AsyncStorage helpers (web) ───────────────────────────────────
async function webGetFaces() {
  const raw = await AsyncStorage.getItem('faces');
  return raw ? JSON.parse(raw) : [];
}
async function webSaveFace(employeeId: string, name: string, embedding: number[]) {
  const faces = await webGetFaces();
  const idx = faces.findIndex((f: any) => f.employee_id === employeeId);
  const entry = { employee_id: employeeId, name, embedding, registered_at: new Date().toISOString() };
  if (idx >= 0) faces[idx] = entry; else faces.push(entry);
  await AsyncStorage.setItem('faces', JSON.stringify(faces));
}
async function webGetLogs() {
  const raw = await AsyncStorage.getItem('attendance');
  return raw ? JSON.parse(raw) : [];
}
async function webLogAttendance(employeeId: string, name: string) {
  const logs = await webGetLogs();
  logs.unshift({ id: Date.now(), employee_id: employeeId, name, timestamp: new Date().toISOString(), synced: 0 });
  await AsyncStorage.setItem('attendance', JSON.stringify(logs));
}

// ── Public API ───────────────────────────────────────────────────
export async function saveFace(employeeId: string, name: string, embedding: number[]) {
  if (Platform.OS === 'web') return webSaveFace(employeeId, name, embedding);
  const db = await getSQLiteDB();
  await db.runAsync(
    'INSERT OR REPLACE INTO faces (employee_id, name, embedding, registered_at) VALUES (?, ?, ?, ?)',
    [employeeId, name, JSON.stringify(embedding), new Date().toISOString()]
  );
}

export async function getAllFaces(): Promise<{ employee_id: string; name: string; embedding: number[] }[]> {
  if (Platform.OS === 'web') {
    const faces = await webGetFaces();
    return faces.map((f: any) => ({ ...f, embedding: Array.isArray(f.embedding) ? f.embedding : JSON.parse(f.embedding) }));
  }
  const db = await getSQLiteDB();
  const rows = await db.getAllAsync('SELECT employee_id, name, embedding FROM faces') as any[];
  return rows.map(r => ({ employee_id: r.employee_id, name: r.name, embedding: JSON.parse(r.embedding) }));
}

export async function logAttendance(employeeId: string, name: string) {
  if (Platform.OS === 'web') return webLogAttendance(employeeId, name);
  const db = await getSQLiteDB();
  await db.runAsync(
    'INSERT INTO attendance (employee_id, name, timestamp, synced) VALUES (?, ?, ?, 0)',
    [employeeId, name, new Date().toISOString()]
  );
}

export async function getAttendanceLogs() {
  if (Platform.OS === 'web') return webGetLogs();
  const db = await getSQLiteDB();
  return await db.getAllAsync('SELECT * FROM attendance ORDER BY timestamp DESC') as any[];
}

export async function getUnsyncedLogs() {
  if (Platform.OS === 'web') {
    const logs = await webGetLogs();
    return logs.filter((l: any) => !l.synced);
  }
  const db = await getSQLiteDB();
  return await db.getAllAsync('SELECT * FROM attendance WHERE synced = 0') as any[];
}

export async function markSynced(ids: number[]) {
  if (Platform.OS === 'web') {
    const logs = await webGetLogs();
    const updated = logs.map((l: any) => ids.includes(l.id) ? { ...l, synced: 1 } : l);
    await AsyncStorage.setItem('attendance', JSON.stringify(updated));
    return;
  }
  const db = await getSQLiteDB();
  for (const id of ids) await db.runAsync('UPDATE attendance SET synced = 1 WHERE id = ?', [id]);
}

export async function purgesynced() {
  if (Platform.OS === 'web') {
    const logs = await webGetLogs();
    await AsyncStorage.setItem('attendance', JSON.stringify(logs.filter((l: any) => !l.synced)));
    return;
  }
  const db = await getSQLiteDB();
  await db.runAsync('DELETE FROM attendance WHERE synced = 1');
}
