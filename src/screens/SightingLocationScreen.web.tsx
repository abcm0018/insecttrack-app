import { SightingLocationMap, type ManualCoordinates } from '@/components/SightingLocationMap.web';
import { ColorsApp } from '@/constants/theme';
import { useSighting } from '@/hooks/useSighting';
import { ROUTES } from '@/navigation/routes';
import { styles } from '@/services/sightingLocation';
import { initialGalleryLocation, hasValidGalleryCoordinates as hasValidCoordinates, type GallerySelectionOrigin } from '@/services/galleryLocationSelection';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SightingLocationScreen() {
    const { draft, saveDraft } = useSighting();
    const [focused, setFocused] = useState(false);
    const [isMapReady, setIsMapReady] = useState(false);
    const [selectedCoordinates, setSelectedCoordinates] = useState<ManualCoordinates | null>(null);
    const [initialCoordinates, setInitialCoordinates] = useState<ManualCoordinates | null>(null);
    const restoreLocationRef = useRef<((coordinates: ManualCoordinates) => void) | null>(null);
    const canUseMap = draft?.photoSource === 'gallery' && draft.photoAccepted === true;
    const initialSelection = initialGalleryLocation(draft);
    const initialLatitude = initialSelection.coordinates?.latitude ?? null;
    const initialLongitude = initialSelection.coordinates?.longitude ?? null;
    const initialOrigin = initialSelection.origin;
    const selectionOrigin = useRef<GallerySelectionOrigin>(initialOrigin);
    const photoUri = draft?.photo.uri;

    useFocusEffect(useCallback(() => {
        if (!photoUri) return;
        const initial = initialLatitude !== null && initialLongitude !== null
            ? { latitude: initialLatitude, longitude: initialLongitude } : null;
        selectionOrigin.current = initialOrigin;
        setInitialCoordinates(initial);
        setSelectedCoordinates(initial);
        setIsMapReady(false);
        setFocused(true);
        if (__DEV__) console.log('[MAP] Inicialización web', { origin: initialOrigin, coordinates: initial });
        return () => setFocused(false);
    }, [photoUri, initialLatitude, initialLongitude, initialOrigin]));

    const canConfirm = canUseMap && isMapReady && hasValidCoordinates(selectedCoordinates);
    const originalExifCoordinates = draft?.photoSource === 'gallery' &&
        draft.photoLocationProposal?.source === 'exif' &&
        draft.photoLocationProposal.status === 'pending-confirmation' &&
        hasValidCoordinates(draft.photoLocationProposal.coords)
        ? draft.photoLocationProposal.coords : null;
    const canRestoreOriginal = originalExifCoordinates !== null && selectedCoordinates !== null &&
        (selectedCoordinates.latitude !== originalExifCoordinates.latitude ||
            selectedCoordinates.longitude !== originalExifCoordinates.longitude);
    const handleSelect = useCallback((coordinates: ManualCoordinates, userInitiated: boolean) => {
        if (!hasValidCoordinates(coordinates)) return;
        if (userInitiated) {
            selectionOrigin.current = selectionOrigin.current.startsWith('exif') ? 'exif-adjusted' : 'manual';
        }
        setSelectedCoordinates(coordinates);
    }, []);

    function handleRestoreOriginal() {
        if (!canRestoreOriginal || !originalExifCoordinates) return;
        selectionOrigin.current = 'exif';
        restoreLocationRef.current?.(originalExifCoordinates);
        setSelectedCoordinates({ ...originalExifCoordinates });
    }

    function handleBack() {
        if (router.canGoBack()) router.back();
        else router.replace(ROUTES.photoReview);
    }

    function handleConfirm() {
        if (!isMapReady || draft?.photoSource !== 'gallery' ||
            !draft.photoAccepted || !hasValidCoordinates(selectedCoordinates)) return;
        if (__DEV__) {
            console.log('[LOCATION] Confirmación web', { origin: selectionOrigin.current, coordinates: selectedCoordinates });
            console.log('[DRAFT] Propuesta EXIF conservada tras confirmar');
        }
        saveDraft({
            ...draft,
            location: { source: 'manual', coords: { ...selectedCoordinates } },
        });
        router.navigate(ROUTES.sighting);
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, styles.compactContent]}>
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        accessibilityRole="button"
                        accessibilityLabel="Volver a revisar la fotografía"
                        onPress={handleBack}
                    >
                        <SymbolView name={{ web: 'chevron_left' }} size={26} tintColor={ColorsApp.text} accessible={false} />
                    </Pressable>
                    <Text style={styles.title} accessibilityRole="header">¿Dónde viste la avispa?</Text>
                </View>
                {!canUseMap ? (
                    <Text style={styles.message}>Primero selecciona y acepta una fotografía de la galería.</Text>
                ) : (
                    <>
                        <Text style={styles.message}>
                            Toca el mapa para señalar el lugar del avistamiento con la mayor precisión posible.
                            Puedes tocar otro punto o arrastrar el marcador para modificarlo.
                        </Text>
                        <View style={styles.mapFrame}>
                            {focused && (
                                <SightingLocationMap
                                    key={`${photoUri}:${initialCoordinates?.latitude}:${initialCoordinates?.longitude}`}
                                    initialCoordinates={initialCoordinates}
                                    onSelect={handleSelect}
                                    onReadyChange={setIsMapReady}
                                    restoreLocationRef={restoreLocationRef}
                                />
                            )}
                        </View>
                        <Text style={[styles.message, styles.selectionStatusText]} accessibilityLiveRegion="polite">
                            {selectedCoordinates
                                ? 'Ubicación seleccionada'
                                : 'Aún no has seleccionado una ubicación.'}
                        </Text>
                        {canRestoreOriginal && (
                            <Pressable
                                style={styles.restoreLocationLink}
                                accessibilityRole="button"
                                accessibilityLabel="Restaurar ubicación original"
                                onPress={handleRestoreOriginal}
                            >
                                <SymbolView
                                    name={{ web: 'undo' }}
                                    size={16}
                                    tintColor={ColorsApp.primary}
                                    accessible={false}
                                />
                                <Text style={styles.restoreLocationLinkText}>Restaurar ubicación original</Text>
                            </Pressable>
                        )}
                    </>
                )}
            </ScrollView>
            {canUseMap && (
                <View style={styles.footer}>
                    <Pressable
                        style={[styles.button, !canConfirm && styles.disabled]}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canConfirm }}
                        disabled={!canConfirm}
                        onPress={handleConfirm}
                    >
                        <Text style={styles.buttonText}>Confirmar ubicación</Text>
                    </Pressable>
                </View>
            )}
        </SafeAreaView>
    );
}
