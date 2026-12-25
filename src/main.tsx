import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {migrateLegacyStorageKeys} from './utils/brandMigration';
import {initMitraNeuralVoiceEngine} from './utils/assistantVoiceEngine';
import {
  FirebaseAuthProvider,
  FirebaseErrorBoundary,
} from './contexts/FirebaseAuthContext';
import { SharedClassRosterProvider } from './contexts/SharedClassRosterContext';

initMitraNeuralVoiceEngine();
migrateLegacyStorageKeys();

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('pwa:offline-ready'));
    },
    onRegisterError(error) {
      console.warn('Service worker registration error:', error);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <FirebaseAuthProvider>
      <SharedClassRosterProvider>
        <App />
      </SharedClassRosterProvider>
    </FirebaseAuthProvider>
  </FirebaseErrorBoundary>
);
