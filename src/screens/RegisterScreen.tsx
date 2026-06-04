/**
 * RegisterScreen
 * Captures 3 frames sequentially, averages the 128-dim descriptors, saves to SQLite.
 */
import React, { useRef, useState, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import FaceProcessor, { FaceProcessorRef } from '../ml/FaceProcessor';
import { saveFace } from '../storage/database';

const CAPTURE_COUNT = 3;
type Stage = 'form' | 'camera' | 'capturing' | 'saving';

export default function RegisterScreen({ navigation }: any) {
  const [permission, requestPermission] = useCameraPermissions();
  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [stage, setStage] = useState<Stage>('form');
  const [processorReady, setProcessorReady] = useState(false);
  const [captureCount, setCaptureCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  const cameraRef = useRef<CameraView>(null);
  const processorRef = useRef<FaceProcessorRef>(null);
  const descriptorsRef = useRef<number[][]>([]);

  const handleStartCamera = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) { Alert.alert('Camera permission required'); return; }
    }
    setStage('camera');
  };

  const startCapture = useCallback(async () => {
    if (!processorReady) {
      Alert.alert('Not ready', 'Face engine still loading...');
      return;
    }
    descriptorsRef.current = [];
    setCaptureCount(0);
    setStage('capturing');
    setStatusMsg('Look straight at the camera');

    while (descriptorsRef.current.length < CAPTURE_COUNT) {
      try {
        setStatusMsg(`Capturing ${descriptorsRef.current.length + 1} of ${CAPTURE_COUNT}...`);
        const photo = await cameraRef.current?.takePictureAsync({
          quality: 0.6, base64: true, skipProcessing: true,
        });
        if (!photo?.base64) { await new Promise(r => setTimeout(r, 400)); continue; }

        const result = await processorRef.current?.processFrame(photo.base64);
        if (result?.detected && result.descriptor.length === 128) {
          descriptorsRef.current.push(result.descriptor);
          setCaptureCount(descriptorsRef.current.length);
          setStatusMsg(`Got ${descriptorsRef.current.length}/${CAPTURE_COUNT} — hold still`);
        } else {
          setStatusMsg('No face detected — look straight ahead');
        }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 600));
    }

    setStage('saving');
    setStatusMsg('Saving...');
    try {
      // Average the raw descriptors — do NOT normalize, Euclidean distance needs raw vectors
      const avg = descriptorsRef.current[0].map((_, i) =>
        descriptorsRef.current.reduce((s, d) => s + d[i], 0) / descriptorsRef.current.length
      );
      await saveFace(employeeId.trim(), name.trim(), avg);
      Alert.alert('Registered', `${name} enrolled successfully.`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert('Save Error', String(e));
      setStage('camera');
    }
  }, [processorReady, employeeId, name, navigation]);

  if (stage === 'form') {
    return (
      <View style={styles.formContainer}>
        <Text style={styles.formTitle}>Register New Face</Text>
        <Text style={styles.label}>Employee ID</Text>
        <TextInput style={styles.input} value={employeeId} onChangeText={setEmployeeId} placeholder="e.g. NHAI-001" autoCapitalize="characters" />
        <Text style={styles.label}>Full Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Rajesh Kumar" />
        <TouchableOpacity
          style={[styles.primaryBtn, (!employeeId.trim() || !name.trim()) && styles.btnDisabled]}
          onPress={handleStartCamera}
          disabled={!employeeId.trim() || !name.trim()}
        >
          <Text style={styles.primaryBtnText}>Open Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FaceProcessor
        ref={processorRef}
        onReady={() => setProcessorReady(true)}
        onError={msg => Alert.alert('Face engine error', msg)}
      />

      <CameraView ref={cameraRef} style={styles.camera} facing="front">
        <View style={styles.overlay}>
          <View style={styles.faceGuide} />
        </View>
        <View style={styles.topBar}>
          {!processorReady ? (
            <View style={styles.row}>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={styles.topBarText}>  Loading face engine...</Text>
            </View>
          ) : (
            <Text style={styles.topBarText}>
              {stage === 'camera' ? 'Ready — tap Capture Face' : statusMsg}
            </Text>
          )}
        </View>
        {stage === 'capturing' && (
          <View style={styles.dotsRow}>
            {Array.from({ length: CAPTURE_COUNT }).map((_, i) => (
              <View key={i} style={[styles.dot, i < captureCount && styles.dotDone]} />
            ))}
          </View>
        )}
      </CameraView>

      <View style={styles.bottomBar}>
        <Text style={styles.personLabel}>{name}  ·  {employeeId}</Text>
        {stage === 'camera' && (
          <TouchableOpacity
            style={[styles.captureBtn, !processorReady && styles.btnDisabled]}
            onPress={startCapture}
            disabled={!processorReady}
          >
            <Text style={styles.captureBtnText}>Capture Face</Text>
          </TouchableOpacity>
        )}
        {(stage === 'capturing' || stage === 'saving') && (
          <View style={styles.row}>
            <ActivityIndicator color="#fff" />
            <Text style={[styles.captureBtnText, { marginLeft: 10 }]}>{statusMsg}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  formContainer: { flex: 1, padding: 24, backgroundColor: '#f0f4f8', justifyContent: 'center' },
  formTitle: { fontSize: 24, fontWeight: 'bold', color: '#1a237e', marginBottom: 28, textAlign: 'center' },
  label: { fontSize: 14, fontWeight: '600', color: '#444', marginBottom: 6, marginTop: 16 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 14, fontSize: 16, borderWidth: 1, borderColor: '#dde2ef' },
  primaryBtn: { backgroundColor: '#1a237e', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 32 },
  btnDisabled: { backgroundColor: '#b0bec5' },
  primaryBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  camera: { flex: 1 },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', alignItems: 'center',
  },
  faceGuide: {
    width: 220, height: 280, borderRadius: 130,
    borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.7)', borderStyle: 'dashed',
  },
  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.6)', paddingTop: 52, paddingBottom: 16, alignItems: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  topBarText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  dotsRow: {
    position: 'absolute', bottom: 28, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', gap: 14,
  },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.25)', borderWidth: 2, borderColor: '#fff' },
  dotDone: { backgroundColor: '#4caf50', borderColor: '#4caf50' },
  bottomBar: { backgroundColor: '#1a237e', padding: 20, paddingBottom: 42, alignItems: 'center', gap: 12 },
  personLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  captureBtn: { backgroundColor: '#00897b', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 48 },
  captureBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});
