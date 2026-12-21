import * as ImagePicker from 'expo-image-picker';
import type { GalleryResult } from '@/types/gallery';
import { readPhotoCaptureTime } from './readPhotoCaptureTime.web';

export async function selectGalleryPhoto(): Promise<GalleryResult> {
    try {
        // Debe ejecutarse antes de cualquier await para conservar la activación del usuario.
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'], allowsMultipleSelection: false,
            allowsEditing: false, quality: 1, base64: false,
        });
        if (result.canceled) return { status: 'cancelled' };
        const photo = result.assets[0];
        if (result.assets.length !== 1 || !photo?.uri?.trim()) return { status: 'error' };
        return { status: 'selected', photo, photoCaptureTime: await readPhotoCaptureTime(photo.file) };
    } catch {
        return { status: 'error' };
    }
}
