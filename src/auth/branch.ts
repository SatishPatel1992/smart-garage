import { File, Paths } from 'expo-file-system';

let activeBranchId: string | null = null;

function branchFile(): File {
  return new File(Paths.document, 'autocare-branch.json');
}

export function getActiveBranchId(): string | null {
  return activeBranchId;
}

export function setActiveBranchId(branchId: string | null): void {
  activeBranchId = branchId;
  void persistActiveBranchId(branchId);
}

export async function loadActiveBranchId(): Promise<string | null> {
  try {
    const file = branchFile();
    if (!file.exists) {
      activeBranchId = null;
      return null;
    }
    const parsed = JSON.parse(await file.text()) as { branchId?: string | null };
    activeBranchId = parsed.branchId ?? null;
    return activeBranchId;
  } catch {
    activeBranchId = null;
    return null;
  }
}

async function persistActiveBranchId(branchId: string | null): Promise<void> {
  try {
    const file = branchFile();
    if (!branchId) {
      if (file.exists) {
        await file.write('');
        file.delete();
      }
      return;
    }
    if (file.exists) file.delete();
    file.create();
    await file.write(JSON.stringify({ branchId }));
  } catch {
    // The next launch simply falls back to the default branch.
  }
}
