import type { PhotoCaptureTime } from '@/types/photoCaptureTime';
import { extractPhotoCaptureTime } from './extractPhotoCaptureTime';

export async function readPhotoCaptureTime(file: Blob | Uint8Array | undefined): Promise<PhotoCaptureTime> {
    if (!file) return { status: 'unknown' };
    try {
        const module = await import('exifr');
        const parse = module.parse ?? module.default.parse;
        // Normalizar el File/Blob evita depender del FileReader interno de exifr
        // y permite leer EXIF situado más allá de los primeros bloques del archivo.
        const bytes = ArrayBuffer.isView(file)
            ? new Uint8Array(file.buffer, file.byteOffset, file.byteLength)
            : new Uint8Array(await file.arrayBuffer());
        const tags: unknown = await parse(bytes, {
            pick: ['DateTimeOriginal', 'OffsetTimeOriginal'],
            reviveValues: false,
            translateValues: false,
            gps: false,
        });
        // Conserva la hora local EXIF como texto, sin conversión a la zona del navegador.
        // No utiliza ModifyDate, File.lastModified, GPS ni el momento de selección.
        return extractPhotoCaptureTime(tags);
    } catch {
        return { status: 'unknown' };
    }
}
