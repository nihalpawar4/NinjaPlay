import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ninjaplay.arcade',
  appName: 'NinjaPlay',
  webDir: 'dist',
  android: {
    backgroundColor: '#0A0E17',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
