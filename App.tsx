import { useState } from 'react';
import { BackendContext, liveBackend } from './src/lib/BackendContext';
import { DemoWorkspace } from './src/DemoWorkspace';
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
  const [review, setReview] = useState(false);
  return (
    <>
      <StatusBar style="light" />
      {review ? <DemoWorkspace onExit={() => setReview(false)} /> :
        <BackendContext.Provider value={liveBackend}>
          <BootstrapGate onOpenReview={Platform.OS !== 'web' ? () => setReview(true) : undefined} />
        </BackendContext.Provider>}
    </>
  );
}
