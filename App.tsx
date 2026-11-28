import { useState } from 'react';
import { BackendContext, liveBackend, makeReviewBackend, reviewAvailable, type Backend } from './src/lib/BackendContext';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { BootstrapGate } from './src/BootstrapGate';

// Display incoming employee notifications even when Connect is foregrounded.
// Web browsers use their own notification handling and do not register here.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export default function App() {
  const [backend, setBackend] = useState<Backend>(liveBackend);
  return (
    <>
      <StatusBar style="light" />
      <BackendContext.Provider value={backend}>
        <BootstrapGate key={backend.review ? 'review' : 'live'}
          onOpenReview={!backend.review && reviewAvailable ? () => setBackend(makeReviewBackend()) : undefined}
          onExitReview={backend.review ? () => setBackend(liveBackend) : undefined} />
      </BackendContext.Provider>
    </>
  );
}
