import '../../../../shared/avatarRenderer.js';
import { AvatarConfig } from '../types/maestro';

export function buildAvatarSVG(cfg?: AvatarConfig, size = 80): string {
  return window.MATH_ATTACK_AVATAR_RENDERER?.buildAvatarSVG(cfg, size) || '';
}
