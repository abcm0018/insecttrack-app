import { AppAlertHost } from '@/components/AppAlertHost';
import { CameraCaptureHost } from '@/components/CameraCaptureHost';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { SightingProvider } from '@/context/SightingContext';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppAlertHost />
      <SightingProvider>
          <View style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false }} />
            <CameraCaptureHost />
          </View>
      </SightingProvider>
    </ThemeProvider>
  );
}
