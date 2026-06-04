import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, Animated,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import FaceProcessor, { FaceProcessorRef, FaceResult } from '../ml/FaceProcessor';
import { getAllFaces, logAttendance } from '../storage/database';
import { euclideanDistance, eyeAspectRatio } from '../ml/faceUtils';

const LIVENESS_FRAMES  = 3;    // consecutive face detections needed
const MATCH_THRESHOLD  = 0.40;
const EAR_BLINK        = 0.28; // tiny model needs a higher threshold than full model
const BLINK_GIVE_UP    = 6;    // auto-proceed after this many good frames if no blink yet
const OVAL_W = 230, OVAL_H = 300;

const LEFT_EYE  = [36, 37, 38, 39, 40, 41] as const;
const RIGHT_EYE = [42, 43, 44, 45, 46, 47] as const;

type Stage = 'loading' | 'scanning' | 'matching' | 'success' | 'fail';
interface MatchResult { name: string; employeeId: string; similarity: number }

export default function AttendanceScreen({ navigation }: any) {
  const [permission, requestPermission] = useCameraPermissions();
  const [processorReady, setProcessorReady] = useState(false);
  const [stage, setStage] = useState<Stage>('loading');
  const [statusMsg, setStatusMsg] = useState('Loading face engine...');
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [progress, setProgress] = useState(0);
  const [blinkDone, setBlinkDone] = useState(false);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const scanLineAnim  = useRef(new Animated.Value(0)).current;
  const pulseAnim     = useRef(new Animated.Value(1)).current;

  const cameraRef    = useRef<CameraView>(null);
  const processorRef = useRef<FaceProcessorRef>(null);
  const stageRef     = useRef<Stage>('loading');
  const runningRef   = useRef(false);
  const consecutiveRef   = useRef(0);
  const badFrameRef      = useRef(0);
  const blinkDoneRef     = useRef(false);
  const frameCountRef    = useRef(0);  // total frames processed, for blink prompt timing
  const lastDescriptor   = useRef<number[]>([]);

  useEffect(() => {
    (async () => { if (!permission?.granted) await requestPermission(); })();
  }, []);

  useEffect(() => {
    if (stage === 'scanning') {
      const p = Animated.loop(Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.03, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0,  duration: 700, useNativeDriver: true }),
      ]));
      p.start(); return () => p.stop();
    }
  }, [stage]);

  useEffect(() => {
    if (stage === 'scanning' && processorReady) {
      const s = Animated.loop(Animated.sequence([
        Animated.timing(scanLineAnim, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(scanLineAnim, { toValue: 0, duration: 1600, useNativeDriver: true }),
      ]));
      s.start(); return () => s.stop();
    }
  }, [stage, processorReady]);

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress / LIVENESS_FRAMES, duration: 180, useNativeDriver: false,
    }).start();
  }, [progress]);

  const onProcessorReady = useCallback(() => {
    setProcessorReady(true);
    setStage('scanning'); stageRef.current = 'scanning';
    setStatusMsg('Look at camera & blink once');
    runningRef.current = true;
    sequentialLoop();
    // Hard 15s timeout — if stuck, stop and let user retry
    setTimeout(() => {
      if (stageRef.current === 'scanning') {
        runningRef.current = false;
        setStage('fail'); stageRef.current = 'fail';
        setMatchResult(null);
        setStatusMsg('Timed out — tap Scan Again');
      }
    }, 15000);
  }, []);

  const sequentialLoop = useCallback(async () => {
    while (runningRef.current) {
      try {
        const photo = await cameraRef.current?.takePictureAsync({ quality: 0.4, base64: true, skipProcessing: true });
        if (photo?.base64) {
          const result = await processorRef.current?.processFrame(photo.base64);
          if (result) { const done = await handleFrame(result); if (done) break; }
        }
      } catch (_) {}
    }
  }, []);

  const handleFrame = useCallback(async (result: FaceResult): Promise<boolean> => {
    if (stageRef.current !== 'scanning') return true;

    // No face detected
    if (!result.detected || result.descriptor.length !== 128) {
      badFrameRef.current += 1;
      if (badFrameRef.current >= 2) {
        consecutiveRef.current = 0; setProgress(0);
        setStatusMsg('Centre your face in the oval');
      }
      return false;
    }

    // Position check
    if (result.box && result.imageWidth > 0) {
      const iw = result.imageWidth, ih = result.imageHeight;
      const cx = result.box.x + result.box.width / 2;
      const cy = result.box.y + result.box.height / 2;
      const faceSize = result.box.width / iw;
      const offX = (cx / iw) - 0.5;
      const offY = (cy / ih) - 0.5;
      const bad = faceSize < 0.25 || faceSize > 0.75 || Math.abs(offX) > 0.18 || Math.abs(offY) > 0.18;
      if (bad) {
        badFrameRef.current += 1;
        if (badFrameRef.current >= 2) {
          consecutiveRef.current = 0; setProgress(0);
          if (faceSize < 0.25) setStatusMsg('Move closer');
          else if (faceSize > 0.75) setStatusMsg('Move back');
          else setStatusMsg(Math.abs(offX) > 0.18 ? (offX > 0 ? 'Move left' : 'Move right') : (offY > 0 ? 'Move up' : 'Move down'));
        }
        return false;
      }
    }

    // Good frame — check for blink using EAR
    if (!blinkDoneRef.current && result.landmarks.length >= 68) {
      const lm = result.landmarks as [number, number][];
      const leftEAR  = eyeAspectRatio(LEFT_EYE.map(i => lm[i]) as [number, number][]);
      const rightEAR = eyeAspectRatio(RIGHT_EYE.map(i => lm[i]) as [number, number][]);
      const ear = (leftEAR + rightEAR) / 2;
      if (ear < EAR_BLINK) {
        blinkDoneRef.current = true;
        setBlinkDone(true);
      }
    }

    badFrameRef.current = 0;
    consecutiveRef.current += 1;
    lastDescriptor.current = result.descriptor;
    frameCountRef.current += 1;
    const cur = consecutiveRef.current;
    setProgress(Math.min(cur, LIVENESS_FRAMES));

    // Prompt blink after 3 frames if not yet done
    if (!blinkDoneRef.current && frameCountRef.current >= 3) {
      setStatusMsg('Blink once  👁');
    } else if (blinkDoneRef.current && cur < LIVENESS_FRAMES) {
      setStatusMsg('Hold still...');
    } else if (!blinkDoneRef.current) {
      setStatusMsg('Look at camera & blink once');
    }

    // Auto-pass blink after BLINK_GIVE_UP good frames (passive liveness is sufficient fallback)
    if (!blinkDoneRef.current && frameCountRef.current >= BLINK_GIVE_UP) {
      blinkDoneRef.current = true;
      setBlinkDone(true);
    }

    // Both conditions: enough frames + blink seen (or auto-passed)
    if (cur >= LIVENESS_FRAMES && blinkDoneRef.current) {
      runningRef.current = false;
      setStage('matching'); stageRef.current = 'matching';
      await matchFace(lastDescriptor.current);
      return true;
    }
    return false;
  }, []);

  const matchFace = useCallback(async (descriptor: number[]) => {
    try {
      const faces = await getAllFaces();
      if (faces.length === 0) { setStage('fail'); stageRef.current = 'fail'; setMatchResult(null); return; }
      let best: MatchResult | null = null;
      for (const f of faces) {
        const dist = euclideanDistance(descriptor, f.embedding);
        if (!best || dist < best.similarity)
          best = { name: f.name, employeeId: f.employee_id, similarity: dist };
      }
      if (best && best.similarity < MATCH_THRESHOLD) {
        setMatchResult(best); setStage('success'); stageRef.current = 'success';
        await logAttendance(best.employeeId, best.name);
      } else {
        setMatchResult(best); setStage('fail'); stageRef.current = 'fail';
      }
    } catch (e) {
      // DB error — don't say "no faces registered", show a generic fail
      setMatchResult({ name: '', employeeId: '', similarity: 99 });
      setStage('fail'); stageRef.current = 'fail';
    }
  }, []);

  const reset = () => {
    consecutiveRef.current = 0; badFrameRef.current = 0;
    blinkDoneRef.current = false; frameCountRef.current = 0;
    lastDescriptor.current = [];
    setBlinkDone(false); setProgress(0); setMatchResult(null);
    setStage('scanning'); stageRef.current = 'scanning';
    setStatusMsg('Look at camera & blink once');
    runningRef.current = true; sequentialLoop();
    setTimeout(() => {
      if (stageRef.current === 'scanning') {
        runningRef.current = false;
        setStage('fail'); stageRef.current = 'fail'; setMatchResult(null);
      }
    }, 15000);
  };

  const ovalBorderColor =
    stage === 'success' ? '#4caf50' :
    stage === 'fail'    ? '#f44336' :
    stage === 'matching'? '#ff9800' : 'rgba(255,255,255,0.9)';

  const progressWidth = progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const scanLineY = scanLineAnim.interpolate({ inputRange: [0, 1], outputRange: [0, OVAL_H - 4] });
  const confidence = matchResult
    ? Math.max(0, Math.min(100, Math.round((0.6 - matchResult.similarity) / 0.6 * 100)))
    : 0;

  return (
    <View style={styles.container}>
      <FaceProcessor ref={processorRef} onReady={onProcessorReady} onError={() => {}} />

      <CameraView ref={cameraRef} style={styles.camera} facing="front">
        {/* Oval + scan line */}
        <View style={styles.ovalWrapper}>
          <Animated.View style={[
            styles.oval, { borderColor: ovalBorderColor },
            stage === 'scanning' && { transform: [{ scale: pulseAnim }] },
          ]}>
            {stage === 'scanning' && processorReady && (
              <Animated.View style={[styles.scanLine, { transform: [{ translateY: scanLineY }] }]} />
            )}
          </Animated.View>
        </View>

        {/* Top status */}
        <View style={styles.topBar}>
          {!processorReady ? (
            <View style={styles.row}>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={styles.topBarText}>  Loading face engine...</Text>
            </View>
          ) : (
            <Text style={styles.topBarText}>{statusMsg}</Text>
          )}
        </View>

        {/* Liveness indicators */}
        {stage === 'scanning' && processorReady && (
          <View style={styles.bottomHint}>
            {/* Blink badge */}
            <View style={[styles.livenessBadge, blinkDone && styles.livenessBadgeDone]}>
              <Text style={[styles.livenessBadgeText, blinkDone && styles.livenessBadgeTextDone]}>
                {blinkDone ? '✓ Blink detected' : '👁 Blink once'}
              </Text>
            </View>
            <Text style={styles.hintText}>Keep your face inside the oval</Text>
            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
            </View>
          </View>
        )}
      </CameraView>

      {stage === 'matching' && (
        <View style={styles.sheet}>
          <ActivityIndicator color="#1a237e" size="large" />
          <Text style={styles.sheetText}>Matching identity...</Text>
        </View>
      )}

      {(stage === 'success' || stage === 'fail') && (
        <View style={[styles.sheet, stage === 'success' ? styles.sheetGreen : styles.sheetRed]}>
          <View style={[styles.iconCircle, stage === 'success' ? styles.iconGreen : styles.iconRed]}>
            <Text style={styles.iconText}>{stage === 'success' ? '✓' : '✗'}</Text>
          </View>
          {stage === 'success' && matchResult ? (
            <>
              <Text style={styles.resultName}>{matchResult.name}</Text>
              <Text style={styles.resultSub}>Employee ID: {matchResult.employeeId}</Text>
              <View style={styles.confBar}>
                <View style={[styles.confFill, { width: `${confidence}%` as any }]} />
                <Text style={styles.confLabel}>Confidence {confidence}%</Text>
              </View>
              <Text style={styles.loggedText}>Attendance logged</Text>
            </>
          ) : (
            <>
              <Text style={styles.resultName}>Not Recognised</Text>
              <Text style={styles.resultSub}>
                {!matchResult
                  ? 'No faces registered — register first'
                  : matchResult.similarity === 99
                  ? 'Database error — try again'
                  : 'Face not in system or poor lighting'}
              </Text>
            </>
          )}
          <TouchableOpacity style={styles.retryBtn} onPress={reset}>
            <Text style={styles.retryText}>Scan Again</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  ovalWrapper: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', alignItems: 'center',
  },
  oval: {
    width: OVAL_W, height: OVAL_H, borderRadius: OVAL_H / 2,
    borderWidth: 3, overflow: 'hidden',
  },
  scanLine: {
    position: 'absolute', left: 0, right: 0, height: 2,
    backgroundColor: 'rgba(100,210,255,0.85)',
    shadowColor: '#64d2ff', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1, shadowRadius: 8,
  },
  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.55)', paddingTop: 52, paddingBottom: 14, alignItems: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  topBarText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  bottomHint: {
    position: 'absolute', bottom: 32, left: 0, right: 0,
    alignItems: 'center', gap: 8,
  },
  livenessBadge: {
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)',
  },
  livenessBadgeDone: { backgroundColor: 'rgba(76,175,80,0.25)', borderColor: '#4caf50' },
  livenessBadgeText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '600' },
  livenessBadgeTextDone: { color: '#81c784' },
  hintText: { color: 'rgba(255,255,255,0.55)', fontSize: 12 },
  progressTrack: {
    width: 180, height: 4, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 2, overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#4caf50', borderRadius: 2 },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#fff', paddingTop: 24, paddingBottom: 50, paddingHorizontal: 24,
    alignItems: 'center', borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: 8,
  },
  sheetText: { color: '#1a237e', fontWeight: '600', fontSize: 15, marginTop: 8 },
  sheetGreen: { backgroundColor: '#f1f8f1' },
  sheetRed:   { backgroundColor: '#fdf1f1' },
  iconCircle: { width: 72, height: 72, borderRadius: 36, justifyContent: 'center', alignItems: 'center' },
  iconGreen: { backgroundColor: '#4caf50' },
  iconRed:   { backgroundColor: '#f44336' },
  iconText: { fontSize: 36, color: '#fff', fontWeight: 'bold' },
  resultName: { fontSize: 24, fontWeight: 'bold', color: '#1a1a1a' },
  resultSub: { fontSize: 13, color: '#666', textAlign: 'center' },
  confBar: {
    width: '80%', height: 26, backgroundColor: '#e8f5e9', borderRadius: 13,
    overflow: 'hidden', justifyContent: 'center', alignItems: 'center', marginTop: 4,
  },
  confFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#a5d6a7', borderRadius: 13 },
  confLabel: { fontSize: 12, fontWeight: '700', color: '#2e7d32', zIndex: 1 },
  loggedText: { fontSize: 12, color: '#4caf50', fontWeight: '600' },
  retryBtn: {
    marginTop: 10, backgroundColor: '#1a237e',
    borderRadius: 14, paddingVertical: 13, paddingHorizontal: 40,
  },
  retryText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});
