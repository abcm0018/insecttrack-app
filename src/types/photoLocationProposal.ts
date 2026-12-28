/** Coordenadas EXIF orientativas; nunca equivalen a una ubicación confirmada. */
export type PhotoLocationProposal = {
    status: 'pending-confirmation';
    source: 'exif';
    coords: {
        latitude: number;
        longitude: number;
    };
};
