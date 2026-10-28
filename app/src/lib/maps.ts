import { Platform } from 'react-native';
import { PROVIDER_GOOGLE } from 'react-native-maps';

// Google Maps on Android; Apple Maps on iOS (works in Expo Go without a Google key).
export const MAP_PROVIDER = Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined;
