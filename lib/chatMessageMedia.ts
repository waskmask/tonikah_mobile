import type { ChatMessage } from '@/lib/chatService';

export function chatUploadError(response: {
    status?: unknown; error?: unknown; message?: unknown; code?: unknown;
}, kind: 'image' | 'voice') {
    const error = response.error;
    const nestedCode = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    const codes = [response.status, response.code, nestedCode, response.message];
    if (codes.some(code => code === 413 || code === '413' || code === 'file_too_large')) {
        return kind === 'image' ? 'photo_upload_too_large' : 'voice_upload_too_large';
    }
    if (codes.includes('image_processing_busy') || codes.includes('voice_upload_busy')) return 'image_processing_busy';
    return null;
}

export function chatImageResize(width = 0, height = 0) {
    if (Math.max(width, height) <= 1200) return null;
    return width >= height ? { width: 1200 } : { height: 1200 };
}

export function mergeChatMessageMedia(previous: ChatMessage, incoming: ChatMessage): ChatMessage {
    if (previous.unsent) return previous;
    if (incoming.unsent) return { ...incoming, media: null };
    if (previous.type !== incoming.type || !previous.media || !incoming.media) return incoming;

    const sameKey = previous.media.key && incoming.media.key
        ? previous.media.key === incoming.media.key
        : !previous.media.key && !incoming.media.key && previous.media.url === incoming.media.url;
    if (!sameKey) return incoming;

    return {
        ...incoming,
        media: {
            ...incoming.media,
            localUri: incoming.media.localUri || previous.media.localUri,
            waveform: incoming.media.waveform?.length
                ? incoming.media.waveform
                : previous.media.waveform,
        },
    };
}
