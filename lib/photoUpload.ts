import { File, FileMode } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';

const blockedHeaders = new Set(['GIF8', 'II*\0', 'MM\0*', 'II+\0', 'MM\0+']);

// Inspect the original before cropping or WebP conversion hides its format.
export async function isAllowedPickedPhoto(asset: ImagePickerAsset): Promise<boolean> {
    if (/^image\/(?:x-)?(?:gif|tiff?)$/i.test(asset.mimeType?.trim() || '')) return false;
    if ([asset.fileName, asset.uri].some(name => /\.(gif|tiff?)$/i.test(name?.split(/[?#]/)[0].trim() || ''))) {
        return false;
    }

    try {
        let bytes: Uint8Array;
        if (asset.file) {
            bytes = new Uint8Array(await asset.file.slice(0, 4).arrayBuffer());
        } else {
            const handle = new File(asset.uri).open(FileMode.ReadOnly);
            try {
                bytes = handle.readBytes(4);
            } finally {
                handle.close();
            }
        }
        return bytes.length === 4 && !blockedHeaders.has(String.fromCharCode(...bytes));
    } catch {
        return false;
    }
}
