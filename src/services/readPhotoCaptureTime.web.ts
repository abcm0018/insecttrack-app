import type { PhotoCaptureTime } from '@/types/photoCaptureTime';
import { extractPhotoCaptureTime } from './extractPhotoCaptureTime';
import { extractPhotoLocation } from './extractPhotoLocation';

async function readExif(file: Blob | Uint8Array | undefined, includeGps: boolean): Promise<unknown> {
    if (!file) return null;
    try {
        const module = await import('exifr');
        const parse = module.parse ?? module.default.parse;
        // Normalizar el File/Blob evita depender del FileReader interno de exifr
        // y permite leer EXIF situado más allá de los primeros bloques del archivo.
        const bytes = ArrayBuffer.isView(file)
            ? new Uint8Array(file.buffer, file.byteOffset, file.byteLength)
            : new Uint8Array(await file.arrayBuffer());
        const tags: unknown = await parse(bytes, {
            pick: ['DateTimeOriginal', 'OffsetTimeOriginal',
                ...(includeGps ? ['GPSLatitude', 'GPSLatitudeRef', 'GPSLongitude', 'GPSLongitudeRef'] : [])],
            reviveValues: false,
            translateValues: false,
            gps: includeGps,
        });
        return tags;
    } catch {
        return null;
    }
}

export async function readPhotoCaptureTime(file: Blob | Uint8Array | undefined): Promise<PhotoCaptureTime> {
    // La lectura utilizada por cámara sigue excluyendo GPS.
    return extractPhotoCaptureTime(await readExif(file, false));
}

export async function readGalleryPhotoMetadata(file: Blob | Uint8Array | undefined) {
    const tags = await readExif(file, true);
    const metadata = {
        // Un bloque GPS ilegible no debe impedir recuperar la fecha válida.
        photoCaptureTime: tags === null ? await readPhotoCaptureTime(file) : extractPhotoCaptureTime(tags),
        photoLocationProposal: extractPhotoLocation(tags),
    };
    if (__DEV__) {
        console.log('[EXIF] Lectura web', { available: tags != null });
        console.log('[EXIF][DATE] Fecha de galería web', metadata.photoCaptureTime);
    }
    return metadata;
}
