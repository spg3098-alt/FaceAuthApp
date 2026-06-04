import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { isOnline } from '../sync/SyncManager';

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation }: any) {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const check = async () => setOnline(await isOnline());
    check();
    const interval = setInterval(check, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.logoRow}>
          <View style={styles.logoCircle}><Text style={styles.logoText}>FA</Text></View>
          <View>
            <Text style={styles.appName}>FaceAuth</Text>
            <Text style={styles.appSub}>NHAI · EdgeAuth</Text>
          </View>
        </View>
        <View style={[styles.statusPill, { backgroundColor: online ? '#e8f5e9' : '#fce4ec' }]}>
          <View style={[styles.dot, { backgroundColor: online ? '#43a047' : '#e53935' }]} />
          <Text style={[styles.statusText, { color: online ? '#2e7d32' : '#c62828' }]}>
            {online ? 'Online' : 'Offline'}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('Attendance')} activeOpacity={0.88}>
          <View style={styles.btnInner}>
            <View style={styles.btnIconWrap}>
              <Text style={styles.btnIcon}>📷</Text>
            </View>
            <View style={styles.btnContent}>
              <Text style={styles.primaryBtnTitle}>Mark Attendance</Text>
              <Text style={styles.primaryBtnDesc}>Liveness check · Face match · Offline log</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.secondaryRow}>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigation.navigate('Register')} activeOpacity={0.88}>
            <Text style={styles.secondaryBtnIcon}>👤</Text>
            <Text style={styles.secondaryBtnTitle}>Register Face</Text>
            <Text style={styles.secondaryBtnDesc}>Enroll personnel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigation.navigate('Logs')} activeOpacity={0.88}>
            <Text style={styles.secondaryBtnIcon}>📋</Text>
            <Text style={styles.secondaryBtnTitle}>Logs & Sync</Text>
            <Text style={styles.secondaryBtnDesc}>AWS sync · purge</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigation.navigate('Manage')} activeOpacity={0.88}>
            <Text style={styles.secondaryBtnIcon}>🗂️</Text>
            <Text style={styles.secondaryBtnTitle}>Deregister</Text>
            <Text style={styles.secondaryBtnDesc}>Remove faces</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.heroCard}>
        <Text style={styles.heroTitle}>Why FaceAuth?</Text>
        <Text style={styles.heroDesc}>Edge AI — works in zero-network NHAI field zones</Text>
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statVal}>128D</Text>
            <Text style={styles.statLbl}>Embedding</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statVal}>&lt;1s</Text>
            <Text style={styles.statLbl}>Inference</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statVal}>95%+</Text>
            <Text style={styles.statLbl}>Accuracy</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statVal}>0KB</Text>
            <Text style={styles.statLbl}>Network Use</Text>
          </View>
        </View>
      </View>

      <Text style={styles.footer}>All AI processing is 100% on-device · No internet required</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#fff', paddingHorizontal: 20, paddingVertical: 14,
    paddingTop: 44, elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4,
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoCircle: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: '#1a237e',
    justifyContent: 'center', alignItems: 'center',
  },
  logoText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  appName: { fontSize: 18, fontWeight: 'bold', color: '#1a237e' },
  appSub: { fontSize: 11, color: '#90a4ae', marginTop: 1 },
  statusPill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
  },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  statusText: { fontSize: 12, fontWeight: '600' },
  heroCard: {
    margin: 16, backgroundColor: '#1a237e', borderRadius: 20, padding: 22,
    elevation: 6, shadowColor: '#1a237e', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10,
  },
  heroTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 6 },
  heroDesc: { color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 20, marginBottom: 18 },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center' },
  statVal: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  statLbl: { color: 'rgba(255,255,255,0.6)', fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.2)' },
  section: { paddingHorizontal: 16, gap: 12, marginTop: 20 },
  primaryBtn: {
    backgroundColor: '#fff', borderRadius: 16, elevation: 3,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6,
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', padding: 18 },
  btnIconWrap: {
    width: 52, height: 52, borderRadius: 14, backgroundColor: '#e8eaf6',
    justifyContent: 'center', alignItems: 'center', marginRight: 14,
  },
  btnIcon: { fontSize: 26 },
  btnContent: { flex: 1 },
  primaryBtnTitle: { fontSize: 16, fontWeight: 'bold', color: '#1a237e' },
  primaryBtnDesc: { fontSize: 12, color: '#90a4ae', marginTop: 3 },
  arrow: { fontSize: 26, color: '#c5cae9', fontWeight: '300' },
  secondaryRow: { flexDirection: 'row', gap: 12 },
  secondaryBtn: {
    flex: 1, backgroundColor: '#fff', borderRadius: 16, padding: 18,
    alignItems: 'center', elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4,
  },
  secondaryBtnIcon: { fontSize: 28, marginBottom: 8 },
  secondaryBtnTitle: { fontSize: 14, fontWeight: 'bold', color: '#1a237e' },
  secondaryBtnDesc: { fontSize: 11, color: '#90a4ae', marginTop: 3 },
  footer: { textAlign: 'center', color: '#b0bec5', fontSize: 11, marginTop: 20, marginBottom: 16 },
});
