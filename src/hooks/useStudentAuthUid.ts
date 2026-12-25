import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase';

/**
 * Resolves the real Firebase Auth user for Firestore operations.
 * Never falls back to synthetic placeholder UIDs like "open-access-user",
 * ensuring `request.auth.uid == uid` security rules always match.
 */
export function useStudentAuthUser(): { uid: string; email: string; displayName: string; ready: boolean } {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [ready, setReady] = useState<boolean>(() => auth.currentUser !== null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (next) => {
      setUser(next);
      setReady(true);
    });
    return unsub;
  }, []);

  return {
    uid: user?.uid || '',
    email: user?.email || '',
    displayName: user?.displayName || '',
    ready,
  };
}
