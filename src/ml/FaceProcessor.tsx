import React, { forwardRef, useImperativeHandle, useRef, useCallback } from 'react';
import { Platform, View } from 'react-native';
import WebView from 'react-native-webview';

export interface FaceResult {
  detected: boolean;
  descriptor: number[];
  landmarks: [number, number][];
  imageWidth: number;
  imageHeight: number;
  box?: { x: number; y: number; width: number; height: number };
}

export interface FaceProcessorRef {
  processFrame: (base64jpeg: string) => Promise<FaceResult>;
}

interface Props {
  onReady?: () => void;
  onError?: (msg: string) => void;
}

const CDN_FACEAPI = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js';
const MODEL_URL   = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';

const FACE_PROCESSOR_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/></head>
<body>
<script>
function post(obj) {
  try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch(_) {}
}

async function init() {
  try {
    post({ type: 'status', msg: 'Loading face-api.js...' });

    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = '${CDN_FACEAPI}';
      s.onload = res;
      s.onerror = () => rej(new Error('Failed to load face-api.js from CDN'));
      document.head.appendChild(s);
    });

    post({ type: 'status', msg: 'Loading models...' });

    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('${MODEL_URL}'),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri('${MODEL_URL}'),
      faceapi.nets.faceRecognitionNet.loadFromUri('${MODEL_URL}'),
    ]);

    post({ type: 'ready' });
  } catch (err) {
    post({ type: 'error', msg: String(err) });
  }
}

async function processFrame(base64jpeg, reqId) {
  try {
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = 'data:image/jpeg;base64,' + base64jpeg;
    });

    const result = await faceapi
      .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ scoreThreshold: 0.5 }))
      .withFaceLandmarks(true)
      .withFaceDescriptor();

    if (!result) {
      post({ type: 'result', reqId, detected: false, descriptor: [], landmarks: [], imageWidth: img.width, imageHeight: img.height });
      return;
    }

    // Reject if the detected face box is too small — means face isn't properly in frame
    const boxW = result.detection.box.width;
    const boxH = result.detection.box.height;
    const minDim = Math.min(img.width, img.height);
    if (boxW < minDim * 0.20 || boxH < minDim * 0.20) {
      post({ type: 'result', reqId, detected: false, descriptor: [], landmarks: [], imageWidth: img.width, imageHeight: img.height });
      return;
    }

    const b = result.detection.box;
    post({
      type: 'result', reqId,
      detected: true,
      descriptor: Array.from(result.descriptor),
      landmarks: result.landmarks.positions.map(p => [p.x, p.y]),
      imageWidth: img.width,
      imageHeight: img.height,
      box: { x: b.x, y: b.y, width: b.width, height: b.height },
    });
  } catch (err) {
    post({ type: 'result', reqId, detected: false, descriptor: [], landmarks: [], imageWidth: 0, imageHeight: 0 });
  }
}

window.addEventListener('message', e => {
  try {
    const msg = JSON.parse(e.data);
    if (msg.type === 'processFrame') processFrame(msg.base64, msg.reqId);
  } catch (_) {}
});
document.addEventListener('message', e => {
  try {
    const msg = JSON.parse(e.data);
    if (msg.type === 'processFrame') processFrame(msg.base64, msg.reqId);
  } catch (_) {}
});

init();
</script>
</body>
</html>`;

const FaceProcessor = forwardRef<FaceProcessorRef, Props>(({ onReady, onError }, ref) => {
  const webviewRef = useRef<WebView>(null);
  const pendingRef = useRef<Map<string, { resolve: (r: FaceResult) => void; reject: (e: Error) => void }>>(new Map());
  let reqCounter = 0;

  useImperativeHandle(ref, () => ({
    processFrame(base64jpeg: string): Promise<FaceResult> {
      return new Promise((resolve, reject) => {
        const reqId = String(++reqCounter);
        pendingRef.current.set(reqId, { resolve, reject });
        setTimeout(() => {
          if (pendingRef.current.has(reqId)) {
            pendingRef.current.delete(reqId);
            reject(new Error('Face processing timeout'));
          }
        }, 10000);
        webviewRef.current?.injectJavaScript(
          `processFrame(${JSON.stringify(base64jpeg)}, ${JSON.stringify(reqId)}); true;`
        );
      });
    },
  }));

  const handleMessage = useCallback((event: any) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'ready') {
        onReady?.();
      } else if (msg.type === 'error') {
        onError?.(msg.msg);
      } else if (msg.type === 'result') {
        const pending = pendingRef.current.get(msg.reqId);
        if (pending) {
          pendingRef.current.delete(msg.reqId);
          pending.resolve({
            detected: msg.detected,
            descriptor: msg.descriptor || [],
            landmarks: msg.landmarks || [],
            imageWidth: msg.imageWidth || 0,
            imageHeight: msg.imageHeight || 0,
            box: msg.box,
          });
        }
      }
    } catch (_) {}
  }, [onReady, onError]);

  if (Platform.OS === 'web') return null;

  return (
    <View style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }}>
      <WebView
        ref={webviewRef}
        source={{ html: FACE_PROCESSOR_HTML, baseUrl: 'https://localhost' }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={['*']}
        mixedContentMode="always"
        allowUniversalAccessFromFileURLs
        allowFileAccess
        cacheEnabled
      />
    </View>
  );
});

export default FaceProcessor;
