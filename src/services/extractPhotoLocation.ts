import type { PhotoLocationProposal } from '@/types/photoLocationProposal';

function decimal(value: unknown): number | null {
    if (typeof value === 'string') {
        const text = value.trim();
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
        value = Number(text);
    }
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function coordinate(value: unknown, reference: unknown, positive: string, negative: string, limit: number): number | null {
    const ref = typeof reference === 'string' ? reference.trim().toUpperCase() : reference;
    if (ref !== undefined && ref !== positive && ref !== negative) return null;

    let degrees: number | null;
    if (Array.isArray(value)) {
        // exifr entrega grados/minutos/segundos; sin hemisferio serían ambiguos.
        if (value.length !== 3 || ref === undefined) return null;
        const [d, m, s] = value.map(decimal);
        if (d === null || m === null || s === null || d < 0 || !Number.isInteger(d)
            || m < 0 || m >= 60 || !Number.isInteger(m) || s < 0 || s >= 60) return null;
        degrees = d + m / 60 + s / 3600;
    } else {
        // Expo puede entregar grados decimales ya firmados (Android) o con referencia (iOS).
        degrees = decimal(value);
    }
    if (degrees === null || !Number.isFinite(degrees) || Math.abs(degrees) > limit) return null;
    if (degrees < 0 && ref === positive) return null;
    if (ref === negative) degrees = -Math.abs(degrees);
    return degrees === 0 ? 0 : degrees;
}

export function extractPhotoLocation(exif: unknown): PhotoLocationProposal | null {
    if (!exif || typeof exif !== 'object' || Array.isArray(exif)) {
        if (__DEV__) console.log('[EXIF][GPS] Sin coordenadas EXIF');
        return null;
    }
    const tags = exif as Record<string, unknown>;
    const latitude = coordinate(tags.GPSLatitude, tags.GPSLatitudeRef, 'N', 'S', 90);
    const longitude = coordinate(tags.GPSLongitude, tags.GPSLongitudeRef, 'E', 'W', 180);
    if (latitude === null || longitude === null) {
        if (__DEV__) console.log('[EXIF][GPS] Coordenadas ausentes o inválidas');
        return null;
    }
    if (__DEV__) console.log('[EXIF][GPS] Coordenadas válidas', { latitude, longitude });
    return { status: 'pending-confirmation', source: 'exif', coords: { latitude, longitude } };
}
