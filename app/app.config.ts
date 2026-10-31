import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Kona',
  slug: 'kona',
  scheme: 'kona',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'in.kona.app',
  },
  android: {
    // Permanent once the first build is uploaded to Play — change it now if needed.
    package: 'in.kona.app',
    versionCode: 1,
    adaptiveIcon: {
      backgroundColor: '#0F766E',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'],
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-image',
    'expo-status-bar',
    'expo-font',
    'expo-web-browser',
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 180, backgroundColor: '#0F766E' },
    ],
    '@react-native-community/datetimepicker',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Kona uses your location to show nearby cleanup spots and to confirm you are at the cleanup when you check in.',
        isAndroidBackgroundLocationEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission: 'Kona uses the camera to take before and after photos of cleanup spots.',
        photosPermission: 'Kona lets you attach photos of a spot that needs cleaning.',
        microphonePermission: false,
      },
    ],
    [
      'react-native-maps',
      { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '' },
    ],
    [
      'expo-build-properties',
      {
        android: {
          // react-native-maps pulls in WorkManager 2.9.1 / Room 2.5, whose rules don't keep the
          // reflective constructors under R8 (on by default since SDK 58). Without this the release
          // build crashes at launch: "Failed to create an instance of ... WorkDatabase".
          // https://github.com/react-native-maps/react-native-maps/issues/6044
          extraProguardRules: [
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
            '-keep class * extends androidx.work.InputMerger { <init>(); }',
          ].join('\n'),
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  owner: 'darpn',
  extra: {
    eas: { projectId: 'e47b4684-f2ef-48e8-be5a-20ee111062a7' },
  },
};

export default config;
