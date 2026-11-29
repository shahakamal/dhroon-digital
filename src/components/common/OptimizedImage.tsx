import React, { useState } from 'react';
import { resolveOptimizedImageUrls } from '../../utils/images';

interface OptimizedImageProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  aspectClassName: string;
  className?: string;
  priority?: boolean;
  onError?: () => void;
}

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  height,
  aspectClassName,
  className = '',
  priority = false,
  onError,
}) => {
  const [loaded, setLoaded] = useState(false);
  const { webpSrc, placeholderSrc, fallbackSrc } = resolveOptimizedImageUrls(src);

  return (
    <div className={`relative overflow-hidden bg-slate-100 ${aspectClassName} ${className}`}>
      {placeholderSrc && !loaded && (
        <img
          src={placeholderSrc}
          alt=""
          aria-hidden="true"
          width={width}
          height={height}
          decoding="sync"
          className="absolute inset-0 z-0 w-full h-full object-cover scale-105 blur-sm pointer-events-none select-none"
        />
      )}
      <picture className="relative z-10 block w-full h-full">
        {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
        <img
          src={fallbackSrc}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'low'}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={onError}
          className="w-full h-full object-cover"
        />
      </picture>
    </div>
  );
};
