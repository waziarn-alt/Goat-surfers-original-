// Rewarded Advertisement Service Abstraction
// Supports official Google H5 Games Ad Placement API (window.adBreak) when configured,
// and falls back to official Development Test Ad Mode when no live ad unit ID is set.

declare global {
  interface Window {
    adBreak?: (config: {
      type: string;
      name: string;
      beforeReward?: (showAdFn: () => void) => void;
      adDismissed?: () => void;
      adViewed?: () => void;
      adBreakDone?: (placementInfo: { breakStatus: string }) => void;
    }) => void;
  }
}

export interface AdAvailability {
  mode: 'live_h5_sdk' | 'official_test_mode';
  label: string;
}

export function getRewardedAdStatus(): AdAvailability {
  if (typeof window !== 'undefined' && typeof window.adBreak === 'function') {
    return {
      mode: 'live_h5_sdk',
      label: 'Google H5 Games Rewarded Ad Network Ready',
    };
  }
  return {
    mode: 'official_test_mode',
    label: 'Development Test Ad Mode (Configure AdSense H5 / AdMob SDK before store release)',
  };
}

export function tryShowLiveRewardedAd(
  placementName: string,
  onRewardVerified: () => void,
  onAdDismissedOrFailed: () => void,
  onFallbackToTestPlayer: () => void
): void {
  if (typeof window !== 'undefined' && typeof window.adBreak === 'function') {
    let rewarded = false;
    window.adBreak({
      type: 'reward',
      name: placementName,
      beforeReward: (showAdFn) => {
        showAdFn();
      },
      adViewed: () => {
        rewarded = true;
        onRewardVerified();
      },
      adDismissed: () => {
        if (!rewarded) onAdDismissedOrFailed();
      },
      adBreakDone: (info) => {
        if (!rewarded && info.breakStatus !== 'viewed') {
          onAdDismissedOrFailed();
        }
      },
    });
    return;
  }

  // No live ad network script injected in development -> open the official test ad player
  onFallbackToTestPlayer();
}
