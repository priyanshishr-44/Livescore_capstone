import { useState } from 'react';

interface TeamEmblemProps {
  name: string;
  shortName: string;
  primaryColor?: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function TeamEmblem({
  name,
  shortName,
  primaryColor = '#1D4ED8',
  logoUrl,
  size = 'md',
}: TeamEmblemProps) {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-[11px] rounded-lg'
      : size === 'lg'
      ? 'w-14 h-14 text-base rounded-2xl'
      : 'w-10 h-10 text-xs rounded-xl';

  if (logoUrl && !imgError) {
    return (
      <img
        src={logoUrl}
        alt={`${name} crest`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims} object-cover border border-slate-200 bg-white shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} flex items-center justify-center font-display font-bold text-white tracking-tight shrink-0 shadow-xs`}
      style={{ backgroundColor: primaryColor || '#1D4ED8' }}
      aria-label={name}
    >
      {shortName.slice(0, 3)}
    </div>
  );
}
