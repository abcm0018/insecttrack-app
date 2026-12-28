import type { SightingDraft } from '@/types/sighting';
import type { SightingLocation } from '@/types/location';

type Coordinates = Extract<SightingLocation, { source: 'manual' }>['coords'];
export type GallerySelectionOrigin = 'exif' | 'exif-adjusted' | 'manual' | 'confirmed';

export function hasValidGalleryCoordinates(value: Coordinates | null | undefined): value is Coordinates {
    return value != null && Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90
        && Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180;
}

export function initialGalleryLocation(draft: SightingDraft | null): {
    coordinates: Coordinates | null;
    origin: GallerySelectionOrigin;
} {
    if (draft?.photoSource !== 'gallery' || !draft.photoAccepted) return { coordinates: null, origin: 'manual' };
    if (draft.location?.source === 'manual' && hasValidGalleryCoordinates(draft.location.coords)) {
        return { coordinates: { ...draft.location.coords }, origin: 'confirmed' };
    }
    const proposal = draft.photoLocationProposal;
    if (proposal?.source === 'exif' && proposal.status === 'pending-confirmation'
        && hasValidGalleryCoordinates(proposal.coords)) {
        return { coordinates: { ...proposal.coords }, origin: 'exif' };
    }
    return { coordinates: null, origin: 'manual' };
}
