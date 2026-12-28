import { ColorsApp } from '@/constants/theme';
import { getWebLocationMessage, obtainLocation, type WebLocationResult } from '@/services/location.web';
import { AppNotice } from '@/components/AppNotice';
import { LOCATION_PROBLEM_TITLES } from '@/constants/location';
import { styles } from '@/services/sightingLocation';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { SightingLocation } from '@/types/location';
import type { Map as LeafletMap, Marker } from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import './SightingLocationMap.web.css';

export type ManualCoordinates =
    Extract<SightingLocation, { source: 'manual' }>['coords'];

type Props = {
    initialCoordinates: ManualCoordinates | null;
    onSelect: (coordinates: ManualCoordinates, userInitiated: boolean) => void;
    onReadyChange: (ready: boolean) => void;
    restoreLocationRef: { current: ((coordinates: ManualCoordinates) => void) | null };
};

export function SightingLocationMap({ initialCoordinates, onSelect, onReadyChange, restoreLocationRef }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const selectionRef = useRef(initialCoordinates);
    const retryTilesRef = useRef<(() => void) | null>(null);
    const locateRef = useRef<((automatic: boolean, fitMarkers?: boolean, requestPermission?: boolean) => Promise<void>) | null>(null);
    const [locating, setLocating] = useState(false);
    const [locationProblem, setLocationProblem] = useState<Extract<WebLocationResult, { ok: false }> | null>(null);
    const [noticeVisible, setNoticeVisible] = useState(false);
    const [mapInitialized, setMapInitialized] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let disposed = false;
        let map: LeafletMap | undefined;
        let marker: Marker | undefined;
        let observer: ResizeObserver | undefined;
        let removeKeyboardListener: (() => void) | undefined;
        let batchFailed = false;
        let userInteracted = selectionRef.current !== null;
        let locatingInProgress = false;
        let referenceMarker: Marker | undefined;
        let referenceCoordinates: [number, number] | null = null;
        onReadyChange(false);
        setMapInitialized(false);
        setStatus('loading');

        // Leaflet accede a window al importarse: nunca se evalúa durante SSR.
        void import('leaflet').then((L) => {
            if (disposed) return;
            const previous = selectionRef.current;
            const instance = L.map(container, {
                center: previous ? [previous.latitude, previous.longitude] : [40, -4],
                zoom: previous ? 15 : 5,
                minZoom: 2,
                maxZoom: 19,
                zoomControl: false,
                worldCopyJump: true,
            });
            map = instance;
            const markInteraction = () => { userInteracted = true; };
            instance.on('dragstart zoomstart', markInteraction);
            locateRef.current = async (automatic, fitMarkers = false, requestPermission = !automatic) => {
                if (locatingInProgress || disposed) return;
                locatingInProgress = true;
                setLocating(true);
                setLocationProblem(null);
                setNoticeVisible(false);
                try {
                    const result = await obtainLocation({ requestPermission });
                    if (disposed) return;
                    if (!result.ok) {
                        setLocationProblem(result);
                        setNoticeVisible(true);
                        return;
                    }
                    const { latitude, longitude } = result.location.coords;
                    referenceCoordinates = [latitude, longitude];
                    const hasNearbySelection = selectionRef.current !== null &&
                        instance.distance([selectionRef.current.latitude, selectionRef.current.longitude], referenceCoordinates) < 40;
                    if (referenceMarker) {
                        referenceMarker.setLatLng(referenceCoordinates);
                        referenceMarker.setIcon(referenceIcon(hasNearbySelection));
                    } else {
                        referenceMarker = L.marker(referenceCoordinates, {
                            icon: referenceIcon(hasNearbySelection), interactive: false,
                            zIndexOffset: 500, title: 'Ubicación actual del dispositivo',
                            alt: 'Ubicación actual del dispositivo',
                        }).addTo(instance);
                    }
                    // GPS solo orientativo: no llama a onSelect ni modifica el marcador verde.
                    if (!(automatic && userInteracted)) {
                        if (fitMarkers) {
                            if (selectionRef.current) {
                                instance.fitBounds([
                                    referenceCoordinates,
                                    [selectionRef.current.latitude, selectionRef.current.longitude],
                                ], { padding: [48, 48], maxZoom: 15 });
                            } else {
                                instance.setView(referenceCoordinates, 15);
                            }
                        } else if (!userInteracted) {
                            instance.setView([latitude, longitude], 15);
                        }
                    }
                } finally {
                    locatingInProgress = false;
                    if (!disposed) setLocating(false);
                }
            };
            setMapInitialized(true);
            void locateRef.current(true, previous === null, true);
            L.control.zoom({
                zoomInTitle: 'Acercar mapa',
                zoomOutTitle: 'Alejar mapa',
            }).addTo(instance);

            const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            });
            tiles.on('loading', () => {
                batchFailed = false;
                setStatus('loading');
                onReadyChange(false);
            });
            tiles.on('tileerror', () => {
                batchFailed = true;
                setStatus('error');
                onReadyChange(false);
            });
            tiles.on('load', () => {
                setStatus(batchFailed ? 'error' : 'ready');
                onReadyChange(!batchFailed);
            });
            tiles.addTo(instance);
            retryTilesRef.current = () => tiles.redraw();

            function pinIcon(color: string, offsetX = 0) {
                return L.divIcon({
                    className: 'insecttrack-location-pin',
                    html: `<span class="insecttrack-location-pin-shape" style="--pin-color:${color}"></span>`,
                iconSize: [30, 38], iconAnchor: [15 + offsetX, 36],
                });
            }
            const referenceIcon = (separated: boolean) => pinIcon('#1976D2', separated ? -13 : 0);

            function select(latitude: number, longitude: number, userInitiated = true) {
                const point = L.latLng(latitude, longitude).wrap();
                if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) ||
                    Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return;

                userInteracted = true;
                const coordinates = { latitude: point.lat, longitude: point.lng };
                selectionRef.current = coordinates;
                const nearby = referenceCoordinates !== null && instance.distance(point, referenceCoordinates) < 40;
                if (referenceMarker) referenceMarker.setIcon(referenceIcon(nearby));
                if (marker) {
                    marker.setLatLng(point);
                } else {
                    marker = L.marker(point, {
                        icon: pinIcon(ColorsApp.primary, nearby ? 13 : 0),
                        draggable: true,
                        autoPan: true,
                        title: 'Lugar del avistamiento. Arrastra para modificarlo.',
                        alt: 'Lugar del avistamiento seleccionado',
                    }).addTo(instance);
                    marker.on('dragend', () => {
                        const position = marker!.getLatLng();
                        select(position.lat, position.lng);
                    });
                }
                if (__DEV__) console.log('[MAP] Marcador web', { action: userInitiated ? 'modified' : 'initialized', coordinates });
                onSelect(coordinates, userInitiated);
            }

            restoreLocationRef.current = (coordinates) => {
                if (!Number.isFinite(coordinates.latitude) || Math.abs(coordinates.latitude) > 90 ||
                    !Number.isFinite(coordinates.longitude) || Math.abs(coordinates.longitude) > 180) return;
                select(coordinates.latitude, coordinates.longitude, false);
                instance.setView([coordinates.latitude, coordinates.longitude], 15);
            };

            // Solo una selección guardada o propuesta EXIF crea el marcador inicial.
            if (previous) select(previous.latitude, previous.longitude, false);
            instance.on('click', (event) => select(event.latlng.lat, event.latlng.lng));
            const handleKeyDown = (event: KeyboardEvent) => {
                if (event.key !== 'Enter' || event.target !== container) return;
                event.preventDefault();
                const center = instance.getCenter();
                select(center.lat, center.lng);
            };
            container.addEventListener('keydown', handleKeyDown);
            removeKeyboardListener = () => container.removeEventListener('keydown', handleKeyDown);

            // La navegación y los cambios de orientación pueden redimensionar el mapa.
            observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
            observer.observe(container);
        }).catch(() => {
            if (disposed) return;
            setStatus('error');
            onReadyChange(false);
        });

        return () => {
            disposed = true;
            restoreLocationRef.current = null;
            retryTilesRef.current = null;
            locateRef.current = null;
            observer?.disconnect();
            removeKeyboardListener?.();
            map?.remove();
        };
    }, [attempt, onReadyChange, onSelect, restoreLocationRef]);

    return (
        <div className="insecttrack-location-map-shell">
            <div
                ref={containerRef}
                className="insecttrack-location-map"
                role="region"
                aria-label="Mapa del lugar del avistamiento. Usa las flechas para moverte y Enter para seleccionar el centro."
                tabIndex={0}
            />
            <Pressable
                style={[styles.recenterButton, { zIndex: 1000 }, (!mapInitialized || locating) && styles.disabled]}
                accessibilityRole="button" accessibilityLabel="Centrar mapa en mi ubicación actual"
                accessibilityState={{ disabled: !mapInitialized || locating, busy: locating }} disabled={!mapInitialized || locating}
                onPress={() => { void locateRef.current?.(false, true); }}
            >
                {locating ? <ActivityIndicator color={ColorsApp.primary} /> :
                    <SymbolView name={{ web: 'my_location' }} size={26} tintColor={ColorsApp.primary} />}
            </Pressable>
            <View style={[styles.mapLegend, { zIndex: 1000 }]} pointerEvents="none">
                <View style={styles.legendItem}><div className="insecttrack-pin-legend insecttrack-pin-legend-gps" /><Text style={styles.legendText}>Tu GPS</Text></View>
                <View style={styles.legendItem}><div className="insecttrack-pin-legend insecttrack-pin-legend-sighting" /><Text style={styles.legendText}>Avistamiento</Text></View>
            </View>
            <AppNotice
                visible={noticeVisible && locationProblem !== null}
                title={locationProblem?.webReason === 'insecure-context'
                    ? 'Conexión segura necesaria'
                    : locationProblem ? LOCATION_PROBLEM_TITLES[locationProblem.reason] : ''}
                message={locationProblem
                    ? getWebLocationMessage(locationProblem) + ' Puedes seguir seleccionando el lugar manualmente en el mapa.' : ''}
                variant={locationProblem?.reason === 'unavailable' ? 'error' : 'warning'}
                onClose={() => setNoticeVisible(false)}
                primaryAction={locationProblem && !['insecure-context', 'unsupported'].includes(locationProblem.webReason ?? '')
                    ? { label: locationProblem.canAskAgain ? 'Solicitar permiso' : 'Reintentar',
                        onPress: () => { void locateRef.current?.(false, true); } }
                    : undefined}
            />
            {status !== 'ready' && (
                <div className="insecttrack-map-status" role="status">
                    {status === 'loading' ? 'Cargando mapa…' : (
                        <>
                            <span>No se ha podido cargar el mapa. Comprueba tu conexión.</span>
                            <button
                                type="button"
                                style={{ backgroundColor: ColorsApp.primary, color: ColorsApp.white }}
                                onClick={() => {
                                    if (retryTilesRef.current) retryTilesRef.current();
                                    else setAttempt((value) => value + 1);
                                }}
                            >
                                Reintentar mapa
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
