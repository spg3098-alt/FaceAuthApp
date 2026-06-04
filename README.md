# FaceAuth — Offline Facial Recognition & Liveness Detection
### NHAI Hackathon 7.0 | Team EdgeAuth

> **Fully offline** face recognition + liveness detection for NHAI field personnel in zero-network zones.  
> Built with React Native · face-api.js · SQLite · AWS Sync

---

## Problem Statement

NHAI field teams operate in remote locations with no internet connectivity. Traditional attendance systems fail here. FaceAuth solves this by running **100% on-device AI** — no server, no cloud, no connectivity required.

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   React Native App                  │
│                                                     │
│  ┌──────────────┐    ┌───────────────────────────┐  │
│  │  expo-camera │───▶│   FaceProcessor (WebView) │  │
│  │  (live feed) │    │   face-api.js engine       │  │
│  └──────────────┘    │   128-dim descriptor       │  │
│                      │   68 facial landmarks      │  │
│                      └──────────────┬────────────┘  │
│                                     │                │
│              ┌──────────────────────▼─────────────┐  │
│              │         Liveness Check              │  │
│              │  1. Passive: 3 consecutive frames   │  │
│              │  2. Active:  EAR blink detection    │  │
│              └──────────────────────┬─────────────┘  │
│                                     │                │
│         ┌───────────────────────────▼────────────┐   │
│         │       Face Matching (Euclidean dist)    │   │
│         │       Threshold: < 0.40                 │   │
│         └───────────────────────────┬────────────┘   │
│                                     │                │
│    ┌────────────────┐    ┌──────────▼─────────────┐  │
│    │  expo-sqlite   │    │    Result + Logging     │  │
│    │  Local DB      │◀───│  attendance record      │  │
│    └────────┬───────┘    └────────────────────────┘  │
│             │                                        │
│    ┌────────▼───────┐                                │
│    │  AWS Sync      │  (when connectivity restored)  │
│    │  + Purge local │                                │
│    └────────────────┘                                │
└─────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Component | Technology | License |
|---|---|---|
| App framework | React Native (Expo SDK 54) | MIT |
| Face detection | face-api.js TinyFaceDetector | MIT |
| Face landmarks | face-api.js 68-point Tiny Model | MIT |
| Face recognition | face-api.js FaceRecognitionNet | MIT |
| Local storage | expo-sqlite (SQLite) | MIT |
| Camera | expo-camera | MIT |
| Network detection | expo-network | MIT |
| Cloud sync | AWS API Gateway + Lambda (scope) | — |

**No paid licenses. No proprietary models.**

---

## AI Model Details

### Face Detection
- **Model**: TinyFaceDetector (face-api.js)
- **Size**: ~190 KB
- **Speed**: ~50ms per frame

### Face Landmark Detection
- **Model**: face_landmark_68_tiny_model
- **Points**: 68 facial landmarks
- **Size**: ~80 KB
- **Used for**: EAR blink detection (liveness)

### Face Recognition
- **Model**: FaceRecognitionNet (ResNet-34 inspired)
- **Output**: 128-dimensional embedding vector
- **Size**: ~6.2 MB
- **Total model size**: ~6.5 MB (well under 20 MB target)

### Matching Algorithm
- **Metric**: Euclidean distance on raw 128-dim vectors
- **Threshold**: 0.40 (same person < 0.40, different person > 0.50)
- **Registration**: Average of 3 frames → stored in SQLite

---

## Liveness Detection

Two-layer anti-spoofing that runs simultaneously:

### Layer 1 — Passive Liveness
Requires 3 consecutive frames with a detected face. A printed photo held up to the camera will have identical pixel values across frames (no natural micro-movements), helping distinguish live subjects.

### Layer 2 — Active Liveness (EAR Blink)
Eye Aspect Ratio (EAR) computed from 68 facial landmarks:

```
EAR = (‖p2−p6‖ + ‖p3−p5‖) / (2 × ‖p1−p4‖)
```

Where p1–p6 are the 6 eye landmark points. EAR drops below **0.28** during a blink. Both eyes are averaged for robustness.

- Live person blinking: EAR ≈ 0.10–0.20
- Open eyes: EAR ≈ 0.28–0.38
- If blink not detected within 6 frames → falls back to passive-only (graceful degradation)

---

## Performance Benchmarks

Tested on mid-range Android device (3GB RAM):

| Metric | Result |
|---|---|
| Model load time (first run, online) | ~8–12 seconds |
| Model load time (cached, offline) | ~3–5 seconds |
| Face detection per frame | ~300–500 ms |
| Total liveness + match time | ~1.5–2.5 seconds |
| Total model size on device | ~6.5 MB |
| SQLite read (10 registered faces) | < 10 ms |

---

## Offline-First Data Flow

```
Registration:
  Camera → 3 frames → face-api.js → avg 128-dim vector → SQLite

Attendance:
  Camera → liveness check → face-api.js → match against SQLite → log

Sync (when online):
  expo-network detects connectivity
  → POST unsynced records to AWS API Gateway
  → On success: mark synced → purge local copies
```

---

## Project Structure

```
FaceAuthV2/
├── App.tsx                          # Navigation (Stack)
├── src/
│   ├── ml/
│   │   ├── FaceProcessor.tsx        # WebView bridge for face-api.js
│   │   └── faceUtils.ts             # EAR, Euclidean distance, cosine similarity
│   ├── screens/
│   │   ├── HomeScreen.tsx           # Main menu + online/offline indicator
│   │   ├── RegisterScreen.tsx       # Face enrollment (3-frame capture)
│   │   ├── AttendanceScreen.tsx     # Liveness + face matching
│   │   ├── LogsScreen.tsx           # Attendance history + AWS sync
│   │   └── ManageScreen.tsx         # Deregister enrolled faces
│   ├── storage/
│   │   └── database.ts              # SQLite + AsyncStorage (web fallback)
│   └── sync/
│       └── SyncManager.ts           # AWS sync + purge logic
```

---

## Integration with Datalake 3.0

FaceAuth is designed as a **drop-in module**. To integrate into the existing Datalake 3.0 React Native app:

1. Copy `src/ml/`, `src/storage/`, `src/sync/` into the Datalake project
2. Install dependencies:
   ```bash
   npx expo install expo-camera expo-sqlite expo-network react-native-webview
   npm install @react-native-async-storage/async-storage
   ```
3. Add `AttendanceScreen` and `RegisterScreen` to the existing navigator
4. Replace `AWS_ENDPOINT` in `SyncManager.ts` with the Datalake API Gateway URL
5. The `FaceProcessor` WebView loads models on first launch and caches in WebView storage

---

## How to Run

```bash
# Clone
git clone https://github.com/spg3098-alt/FaceAuthApp.git
cd FaceAuthApp

# Install
npm install

# Start (Expo Go)
npx expo start
```

Scan the QR code with **Expo Go** (SDK 54+) on Android or iOS.

---

## How to Use

### Register a Face
1. Home → **Register Face**
2. Enter Employee ID and Name → **Open Camera**
3. Face the camera straight — app captures 3 frames automatically
4. Embedding saved to device SQLite database

### Mark Attendance
1. Home → **Mark Attendance**
2. Look at camera — **blink once**
3. System verifies liveness + matches face
4. Record logged offline, synced to AWS when online

### View Logs & Sync
1. Home → **Logs & Sync**
2. View all attendance records with sync status
3. Tap **Sync to AWS** when network is available — synced records are purged locally

---

## Team

**Team EdgeAuth** — NHAI Hackathon 7.0  
GitHub: [spg3098-alt/FaceAuthApp](https://github.com/spg3098-alt/FaceAuthApp)
