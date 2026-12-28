import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type StoredUser = { id: string; email: string; name: string | null; role: string | null; branchId?: string | null };

export type StoredSession = {
  accessToken: string;
  refreshToken: string;
  user: StoredUser;
};

function sessionFile(): File {
  return new File(Paths.document, 'autocare-session.json');
}

function parseSession(saved: string): StoredSession | null {
  const parsed = JSON.parse(saved) as Partial<StoredSession>;
  if (!parsed.accessToken || !parsed.refreshToken || !parsed.user?.id || !parsed.user.email) return null;
  return {
    accessToken: parsed.accessToken,
    refreshToken: parsed.refreshToken,
    user: {
      id: parsed.user.id,
      email: parsed.user.email,
      name: parsed.user.name ?? null,
      role: parsed.user.role ?? null,
      branchId: parsed.user.branchId ?? null,
    },
  };
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    if (Platform.OS === 'web') {
      const saved = globalThis.localStorage.getItem('autocare-session');
      return saved ? parseSession(saved) : null;
    }

    const file = sessionFile();
    if (!file.exists) return null;
    return parseSession(await file.text());
  } catch {
    return null;
  }
}

export async function saveSession(session: StoredSession): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage.setItem('autocare-session', JSON.stringify(session));
    return;
  }

  const file = sessionFile();
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage.removeItem('autocare-session');
      return;
    }

    const file = sessionFile();
    if (!file.exists) return;
    await file.write('');
    file.delete();
  } catch {
    // The next launch simply finds no session.
  }
}
