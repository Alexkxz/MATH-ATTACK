import React, { useMemo } from 'react';
import { AvatarConfig } from '../types/ranking';
import { buildAvatarSVG } from '../utils/avatar';

interface StudentAvatarProps {
  name: string;
  avatarConfig?: AvatarConfig;
  size?: number;
  className?: string;
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({
  name,
  avatarConfig,
  size = 48,
  className = ''
}) => {
  const svgContent = useMemo(() => {
    return buildAvatarSVG(avatarConfig || {}, size);
  }, [avatarConfig, size]);

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 border border-white/10 bg-slate-950 shadow-inner ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Avatar de ${name}`}
      dangerouslySetInnerHTML={{ __html: svgContent }}
    />
  );
};
