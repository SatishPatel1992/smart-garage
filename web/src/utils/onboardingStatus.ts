const ONBOARDING_DONE_KEY = 'smart_garage_onboarding_completed';

export function setOnboardingCompleted(done: boolean): void {
  try {
    if (done) {
      localStorage.setItem(ONBOARDING_DONE_KEY, '1');
    } else {
      localStorage.removeItem(ONBOARDING_DONE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getOnboardingCompleted(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}
