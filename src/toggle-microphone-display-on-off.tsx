import { MenuBarExtra, showHUD, Icon } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import {
  getMicStatus,
  toggleMicrophone,
  getFallbackVolume,
  LAST_VOLUME_KEY,
  getMenuBarVisible,
  setMenuBarVisible,
} from "./lib/mic-utils";
import { LocalStorage } from "@raycast/api";

export default function Command() {
  const { data: status, isLoading, mutate } = useCachedPromise(getMicStatus);
  const { data: isVisible, mutate: mutateVisibility } = useCachedPromise(getMenuBarVisible);

  const handleToggle = async () => {
    // Calculate what the new state will be for optimistic update
    const currentMuted = status?.muted ?? false;
    const newMuted = !currentMuted;

    let newVolume: number;
    if (newMuted) {
      newVolume = 0;
    } else {
      // Will unmute - get the expected volume
      const storedVolume = await LocalStorage.getItem<string>(LAST_VOLUME_KEY);
      if (storedVolume) {
        const parsed = parseInt(storedVolume, 10);
        newVolume = !isNaN(parsed) && parsed > 0 ? parsed : getFallbackVolume();
      } else {
        newVolume = getFallbackVolume();
      }
    }

    try {
      await mutate(toggleMicrophone(), {
        optimisticUpdate: () => ({ volume: newVolume, muted: newMuted }),
      });
    } catch (error) {
      console.error("Failed to toggle microphone:", error);
      await showHUD("❌ Failed to toggle microphone");
    }
  };

  const handleToggleVisibility = async () => {
    const newVisible = !isVisible;
    try {
      await mutateVisibility(setMenuBarVisible(newVisible), {
        optimisticUpdate: () => newVisible,
      });
    } catch (error) {
      console.error("Failed to toggle menu bar visibility:", error);
      await showHUD("❌ Failed to toggle menu bar visibility");
    }
  };

  // If visibility is still loading, don't render anything
  if (isVisible === undefined) {
    return null;
  }

  // When hidden, show minimal icon with only "Show Menu Bar Icon" option
  if (!isVisible) {
    return (
      <MenuBarExtra icon={Icon.EyeSlash} isLoading={isLoading}>
        <MenuBarExtra.Item title="Show Menu Bar Icon" onAction={handleToggleVisibility} />
      </MenuBarExtra>
    );
  }

  // When visible, show full menu bar with microphone controls
  const isMuted = status?.muted ?? false;
  const menuBarIcon = isMuted ? Icon.MicrophoneDisabled : Icon.Microphone;

  return (
    <MenuBarExtra icon={menuBarIcon} isLoading={isLoading}>
      <MenuBarExtra.Item title={isMuted ? "Unmute Microphone" : "Mute Microphone"} onAction={handleToggle} />
      {status !== undefined && <MenuBarExtra.Item title={`Volume: ${status.volume}%`} />}
      <MenuBarExtra.Separator />
      <MenuBarExtra.Item title="Hide Menu Bar Icon" onAction={handleToggleVisibility} />
    </MenuBarExtra>
  );
}
