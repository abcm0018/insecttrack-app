import * as ImagePicker from "expo-image-picker";

import { GalleryResult } from "@/types/gallery";
import { extractPhotoCaptureTime } from "./extractPhotoCaptureTime";
import { extractPhotoLocation } from "./extractPhotoLocation";

export async function selectGalleryPhoto(): Promise<GalleryResult> {
    try {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsMultipleSelection: false,
            allowsEditing: false,
            quality: 1,
            preferredAssetRepresentationMode:
                ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
            exif: true,
            base64: false,
        });

        if (result.canceled) {
            return { status: 'cancelled' };
        }

        const photo = result.assets[0];

        if (result.assets.length !== 1 || !photo?.uri?.trim()) {
            return { status: 'error' };
        }

        const photoCaptureTime = extractPhotoCaptureTime(photo.exif);

        if (__DEV__) {
            console.log('[EXIF] Lectura móvil', { available: photo.exif != null });
            console.log(
                '[EXIF][DATE] Fecha de galería móvil',
                photoCaptureTime
            );
        }

        return {
            status: 'selected',
            photo,
            photoCaptureTime,
            photoLocationProposal: extractPhotoLocation(photo.exif),
        };
    } catch (error) {

        console.warn(
            'Error al abrir o utilizar la galería:',
            error
        );
        return {
            status: 'error'
        };
    }
}