import { LocalStorage, getPreferenceValues, showHUD } from "@raycast/api";
import { runAppleScript } from "@raycast/utils";

export const LAST_VOLUME_KEY = "lastInputVolume";
export const MIC_MUTED_KEY = "micMuted";
export const MENU_BAR_VISIBLE_KEY = "menuBarVisible";
export const DEFAULT_FALLBACK_VOLUME = 70;

export interface Preferences {
  fallbackUnmutedVolume?: string;
}

/**
 * Get the current microphone input volume (0-100)
 * Returns null if the volume cannot be read (e.g. "missing value" from AppleScript)
 */
export async function getCurrentInputVolume(): Promise<number | null> {
  const result = await runAppleScript("return input volume of (get volume settings)");
  const trimmed = result.trim();
  // Handle "missing value" or any non-numeric response
  if (!trimmed || trimmed === "missing value") {
    return null;
  }
  const parsed = parseInt(trimmed, 10);
  if (isNaN(parsed)) {
    return null;
  }
  return parsed;
}

/**
 * Set the microphone input volume (0-100)
 */
export async function setInputVolume(volume: number): Promise<void> {
  const clampedVolume = Math.max(0, Math.min(100, Math.round(volume)));
  await runAppleScript(`set volume input volume ${clampedVolume}`);
}

/**
 * Get the fallback volume from preferences or use default
 */
export function getFallbackVolume(): number {
  const preferences = getPreferenceValues<Preferences>();
  const prefValue = preferences.fallbackUnmutedVolume;
  if (prefValue) {
    const parsed = parseInt(prefValue, 10);
    if (!isNaN(parsed) && parsed > 0 && parsed <= 100) {
      return parsed;
    }
  }
  return DEFAULT_FALLBACK_VOLUME;
}

/**
 * Get the stored mute state from LocalStorage
 * Returns null if no state has been stored yet
 */
export async function getStoredMuted(): Promise<boolean | null> {
  const stored = await LocalStorage.getItem<string>(MIC_MUTED_KEY);
  if (stored === "true") return true;
  if (stored === "false") return false;
  return null;
}

/**
 * Save the mute state to LocalStorage
 */
export async function setStoredMuted(muted: boolean): Promise<void> {
  await LocalStorage.setItem(MIC_MUTED_KEY, muted ? "true" : "false");
}

/**
 * Get the menu bar visibility state from LocalStorage
 * Returns true if visible (default), false if hidden
 */
export async function getMenuBarVisible(): Promise<boolean> {
  const stored = await LocalStorage.getItem<string>(MENU_BAR_VISIBLE_KEY);
  if (stored === "false") return false;
  if (stored === "true") return true;
  return true; // Default to visible
}

/**
 * Save the menu bar visibility state to LocalStorage
 * Returns the new visibility state
 */
export async function setMenuBarVisible(visible: boolean): Promise<boolean> {
  await LocalStorage.setItem(MENU_BAR_VISIBLE_KEY, visible ? "true" : "false");
  return visible;
}

/**
 * Toggle the microphone mute state
 * Returns the new volume level
 */
export async function toggleMicrophone(): Promise<number> {
  const currentVolume = await getCurrentInputVolume();
  const storedMuted = await getStoredMuted();

  // Determine if currently muted:
  // - If we can read volume, use that (0 = muted)
  // - Otherwise fall back to stored state
  // - Default to false (unmuted) if no info available
  let isMutedNow: boolean;
  if (currentVolume !== null) {
    isMutedNow = currentVolume === 0;
  } else if (storedMuted !== null) {
    isMutedNow = storedMuted;
  } else {
    isMutedNow = false;
  }

  if (isMutedNow) {
    // Unmute: restore last volume or use fallback
    const storedVolume = await LocalStorage.getItem<string>(LAST_VOLUME_KEY);
    let targetVolume = getFallbackVolume();

    if (storedVolume) {
      const parsed = parseInt(storedVolume, 10);
      if (!isNaN(parsed) && parsed > 0) {
        targetVolume = parsed;
      }
    }

    await setInputVolume(targetVolume);
    await setStoredMuted(false);
    await showHUD(`🎙️ Microphone unmuted (${targetVolume}%)`);
    return targetVolume;
  } else {
    // Mute: save current volume (if available) and set to 0
    if (currentVolume !== null && currentVolume > 0) {
      await LocalStorage.setItem(LAST_VOLUME_KEY, currentVolume.toString());
    }
    await setInputVolume(0);
    await setStoredMuted(true);
    await showHUD("🔇 Microphone muted");
    return 0;
  }
}

export interface MicStatus {
  volume: number;
  muted: boolean;
}

/**
 * Get the current microphone status for display in the menu bar
 */
export async function getMicStatus(): Promise<MicStatus> {
  const systemVolume = await getCurrentInputVolume();
  const storedMuted = await getStoredMuted();

  // Determine muted state using same logic as toggle
  let muted: boolean;
  if (systemVolume !== null) {
    muted = systemVolume === 0;
  } else if (storedMuted !== null) {
    muted = storedMuted;
  } else {
    muted = false;
  }

  // Determine display volume:
  // - If system volume is readable, use that
  // - Otherwise, infer from stored state
  let volume: number;
  if (systemVolume !== null) {
    volume = systemVolume;
  } else if (muted) {
    volume = 0;
  } else {
    // Use stored last volume or fallback
    const storedVolume = await LocalStorage.getItem<string>(LAST_VOLUME_KEY);
    if (storedVolume) {
      const parsed = parseInt(storedVolume, 10);
      if (!isNaN(parsed) && parsed > 0) {
        volume = parsed;
      } else {
        volume = getFallbackVolume();
      }
    } else {
      volume = getFallbackVolume();
    }
  }

  return { volume, muted };
}
