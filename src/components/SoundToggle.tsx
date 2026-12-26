import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  isGlobalSoundEnabled,
  isSoundEnabled,
  subscribeGlobalSoundEnabled,
  subscribeSoundEnabled,
  toggleSoundEnabled,
} from '../utils/soundEffects';
import { useLocale } from '../contexts/LocaleContext';

interface SoundToggleProps {
  variant?: 'light' | 'dark';
  className?: string;
}

export const SoundToggle: React.FC<SoundToggleProps> = ({
  variant = 'light',
  className = '',
}) => {
  const { isEn } = useLocale();
  const [enabled, setEnabled] = useState<boolean>(() => isSoundEnabled());
  const [globalAllowed, setGlobalAllowed] = useState<boolean>(() => isGlobalSoundEnabled());

  useEffect(() => {
    setEnabled(isSoundEnabled());
    setGlobalAllowed(isGlobalSoundEnabled());
    const unsubUser = subscribeSoundEnabled(setEnabled);
    const unsubGlobal = subscribeGlobalSoundEnabled((allowed) => {
      setGlobalAllowed(allowed);
      setEnabled(isSoundEnabled());
    });
    return () => {
      unsubUser();
      unsubGlobal();
    };
  }, []);

  if (!globalAllowed) {
    return null;
  }

  const label = enabled
    ? isEn
      ? 'Mute sound effects and voice feedback'
      : 'كتم المؤثرات الصوتية والتعليق الصوتي'
    : isEn
      ? 'Enable sound effects and voice feedback'
      : 'تفعيل المؤثرات الصوتية والتعليق الصوتي';

  const variantClasses =
    variant === 'dark'
      ? enabled
        ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
        : 'border-white/15 bg-white/5 text-white/60 hover:text-white hover:bg-white/10'
      : enabled
        ? 'border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low'
        : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface';

  return (
    <button
      type="button"
      data-testid="sound-toggle-btn"
      onClick={() => setEnabled(toggleSoundEnabled())}
      aria-pressed={enabled}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl border transition-colors shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary ${variantClasses} ${className}`}
    >
      {enabled ? (
        <Volume2 className="w-[18px] h-[18px]" aria-hidden="true" />
      ) : (
        <VolumeX className="w-[18px] h-[18px]" aria-hidden="true" />
      )}
    </button>
  );
};
