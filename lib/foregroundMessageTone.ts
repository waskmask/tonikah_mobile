import { AppState, Platform } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

// A short original tone. Do not change the app-wide recording/audio mode here.
let lastPlayedAt = 0;
let player: AudioPlayer | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | undefined;

export function stopForegroundMessageTone() {
    if (cleanupTimer) clearTimeout(cleanupTimer);
    cleanupTimer = undefined;
    const previous = player;
    player = null;
    try { previous?.remove(); } catch { /* Audio teardown must not affect chat. */ }
}

export function playForegroundMessageTone() {
    if (Platform.OS === 'web' || AppState.currentState !== 'active') return;
    const now = Date.now();
    if (now - lastPlayedAt < 1500) return;
    lastPlayedAt = now;
    stopForegroundMessageTone();
    try {
        player = createAudioPlayer(require('../assets/sounds/message-soft.wav'));
        player.volume = 0.35;
        player.play();
        cleanupTimer = setTimeout(stopForegroundMessageTone, 1500);
    } catch {
        stopForegroundMessageTone();
    }
}
