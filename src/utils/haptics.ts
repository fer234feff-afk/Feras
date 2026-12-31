export function hapticLight(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(6);
    }
  } catch {
    // Silent no-op on browsers without Vibration API (e.g., iOS Safari)
  }
}

export function hapticSelection(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(4);
    }
  } catch {
    // Silent no-op
  }
}
