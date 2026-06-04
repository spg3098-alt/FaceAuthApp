import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getAllFaces, saveFace } from '../storage/database';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

async function deleteFace(employeeId: string) {
  if (Platform.OS === 'web') {
    const raw = await AsyncStorage.getItem('faces');
    const faces = raw ? JSON.parse(raw) : [];
    await AsyncStorage.setItem('faces', JSON.stringify(faces.filter((f: any) => f.employee_id !== employeeId)));
    return;
  }
  const db = await SQLite.openDatabaseAsync('faceauth.db');
  await db.runAsync('DELETE FROM faces WHERE employee_id = ?', [employeeId]);
}

export default function ManageScreen() {
  const [faces, setFaces] = useState<{ employee_id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const data = await getAllFaces();
    setFaces(data.map(f => ({ employee_id: f.employee_id, name: f.name })));
    setLoading(false);
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const handleDelete = (employeeId: string, name: string) => {
    Alert.alert(
      'Delete Face',
      `Remove ${name} from the system? Their attendance logs will remain.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            await deleteFace(employeeId);
            await load();
          },
        },
      ]
    );
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#1a237e" size="large" /></View>;
  }

  return (
    <View style={styles.container}>
      {faces.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyTitle}>No faces registered</Text>
          <Text style={styles.emptySub}>Register an employee from the home screen</Text>
        </View>
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.headerCount}>{faces.length} registered</Text>
          </View>
          <FlatList
            data={faces}
            keyExtractor={item => item.employee_id}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{(item.name || '?')[0].toUpperCase()}</Text>
                </View>
                <View style={styles.info}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.id}>ID: {item.employee_id}</Text>
                </View>
                <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item.employee_id, item.name)}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            )}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { backgroundColor: '#1a237e', padding: 16 },
  headerCount: { color: 'rgba(255,255,255,0.8)', fontSize: 13, textAlign: 'center' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  emptyIcon: { fontSize: 52 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: '#1a237e' },
  emptySub: { fontSize: 13, color: '#999' },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4,
  },
  avatar: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: '#e8eaf6',
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: 20, fontWeight: 'bold', color: '#1a237e' },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600', color: '#1a1a1a' },
  id: { fontSize: 12, color: '#888', marginTop: 2 },
  deleteBtn: {
    backgroundColor: '#fce4ec', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10,
  },
  deleteBtnText: { color: '#c62828', fontWeight: '600', fontSize: 13 },
});
