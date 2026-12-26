import { playErrorTone, playSavePopChime } from './soundEffects';

export function playSaveSuccessSound(): void {
  playSavePopChime();
}

export function playSaveErrorSound(): void {
  playErrorTone();
}
