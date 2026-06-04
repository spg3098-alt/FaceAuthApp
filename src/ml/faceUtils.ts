// face-api.js was trained with Euclidean distance — same person < 0.5, reject > 0.6
export function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function eyeAspectRatio(eyePoints: [number, number][]): number {
  const dist = (p1: [number, number], p2: [number, number]) =>
    Math.sqrt(Math.pow(p1[0] - p2[0], 2) + Math.pow(p1[1] - p2[1], 2));
  const vertical1 = dist(eyePoints[1], eyePoints[5]);
  const vertical2 = dist(eyePoints[2], eyePoints[4]);
  const horizontal = dist(eyePoints[0], eyePoints[3]);
  return (vertical1 + vertical2) / (2.0 * horizontal);
}

export function mouthAspectRatio(mouthPoints: [number, number][]): number {
  const dist = (p1: [number, number], p2: [number, number]) =>
    Math.sqrt(Math.pow(p1[0] - p2[0], 2) + Math.pow(p1[1] - p2[1], 2));
  // 6 mouth points: corners at 0,3; vertical pairs at 1,5 and 2,4
  const vertical1 = dist(mouthPoints[1], mouthPoints[5]);
  const vertical2 = dist(mouthPoints[2], mouthPoints[4]);
  const horizontal = dist(mouthPoints[0], mouthPoints[3]);
  return (vertical1 + vertical2) / (2.0 * horizontal);
}

export function normalize(arr: number[]): number[] {
  const norm = Math.sqrt(arr.reduce((s, v) => s + v * v, 0));
  return arr.map(v => v / (norm + 1e-10));
}

// Estimate head yaw from nose tip vs eye midpoint horizontal offset
export function headYaw(landmarks: [number, number][]): number {
  const leftEye = landmarks[36];
  const rightEye = landmarks[45];
  const noseTip = landmarks[30];
  const eyeMidX = (leftEye[0] + rightEye[0]) / 2;
  const eyeWidth = Math.abs(rightEye[0] - leftEye[0]);
  return (noseTip[0] - eyeMidX) / (eyeWidth + 1e-6);
}
