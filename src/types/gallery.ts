import type { ImagePickerAsset } from 'expo-image-picker';
import { PhotoCaptureTime } from './photoCaptureTime';
import type { PhotoLocationProposal } from './photoLocationProposal';

export type GalleryResult =
    | {
        status: 'selected';
        photo: ImagePickerAsset;
        photoCaptureTime: PhotoCaptureTime;
        photoLocationProposal: PhotoLocationProposal | null;
    }
    | {
        status: 'cancelled';
    }
    | {
        status: 'permission-denied';
        canAskAgain: boolean;
    }
    | {
        status: 'error';
    };