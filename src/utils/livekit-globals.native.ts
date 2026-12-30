import { registerGlobals } from '@livekit/react-native';

let initialized = false;

export function ensureLiveKitGlobals() {
  if (initialized) return;
  initialized = true;
  try {
    registerGlobals();
  } catch (e) {
    console.warn('[LiveKit] Failed to register WebRTC globals:', e);
  }
}
