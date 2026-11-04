export {};

declare global {
  interface Window {
    MATH_ATTACK_AVATAR_RENDERER?: {
      buildAvatarSVG: (config?: unknown, size?: number) => string;
    };
  }
}
