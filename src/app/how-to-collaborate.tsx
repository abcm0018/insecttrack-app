import { useReportSighting } from '@/hooks/useReportSighting';
import HowToCollaborateScreen from '@/screens/HowToCollaborateScreen';
import { Platform } from 'react-native';

export default function HowToCollaborateRoute() {
  const { isLoading, isCameraActive, isBusy, handleReportPress } = useReportSighting();

  return <HowToCollaborateScreen
    onReportPress={handleReportPress}
    isBusy={isBusy}
    reportLabel={isLoading ? 'Obteniendo ubicación…' : isCameraActive && Platform.OS !== 'web' ? 'Cámara en curso…' : 'Comunicar avistamiento'}
  />;
}
