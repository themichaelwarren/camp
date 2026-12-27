import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as googleService from '../services/googleService';

interface ArtworkImageProps {
  fileId?: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  fallback: React.ReactNode;
  lazy?: boolean;
  /** Width of the thumbnail to ask for (200, 400, 800 or 1600). Defaults to 400. */
  thumb?: number;
  onNeedsRelink?: (fileId: string) => void;
}

const blobUrlCache = new Map<string, string>();

/** Show a file we already have (e.g. a just-uploaded image) without waiting on Drive to serve it back. */
export const primeArtworkCache = (fileId: string, blob: Blob) => {
  blobUrlCache.set(fileId, URL.createObjectURL(blob));
};

const parseFileId = (url?: string) => {
  if (!url) return undefined;
  const match = url.match(/\/d\/([^/]+)/) || url.match(/[?&]id=([^&]+)/);
  return match ? match[1] : undefined;
};

const ArtworkImage: React.FC<ArtworkImageProps> = ({ fileId, fallbackUrl, alt, className, containerClassName, fallback, lazy = true, thumb = 400, onNeedsRelink }) => {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Covers are link-shared, so we first ask the Worker for a small cached thumbnail with a plain <img>: images
  // load in parallel and the browser keeps them across reloads. Only if that fails (a private file) do we fall
  // back to fetching the file with the sign-in token. Stored as the file id so a new file starts fresh.
  const [thumbFailedFor, setThumbFailedFor] = useState<string | null>(null);
  const [needsRelink, setNeedsRelink] = useState(false);
  const [isVisible, setIsVisible] = useState(!lazy);
  // Real Drive ids are long; stray values like "0" or "1" in a sheet cell would only cost failed requests
  const effectiveFileId = useMemo(() => {
    const id = fileId || parseFileId(fallbackUrl);
    return id && id.length >= 10 ? id : undefined;
  }, [fileId, fallbackUrl]);
  const thumbFailed = !!effectiveFileId && thumbFailedFor === effectiveFileId;

  useEffect(() => {
    let cancelled = false;
    // Reset immediately when fileId changes so stale artwork doesn't persist
    const cached = effectiveFileId ? blobUrlCache.get(effectiveFileId) : undefined;
    setObjectUrl(cached || null);
    setLoadError(false);
    setNeedsRelink(false);

    const load = async () => {
      if (!effectiveFileId || !isVisible || cached || !thumbFailed) return;
      try {
        const blob = await googleService.fetchDriveFile(effectiveFileId);
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        blobUrlCache.set(effectiveFileId, url);
        setObjectUrl(url);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof googleService.DriveAccessError) {
          setNeedsRelink(true);
        }
        console.error('Failed to load artwork', error);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [effectiveFileId, isVisible, thumbFailed]);

  useEffect(() => {
    if (!lazy) return;
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy]);

  let content: React.ReactNode = fallback;
  if (objectUrl) {
    content = <img src={objectUrl} alt={alt} className={className} loading={lazy ? 'lazy' : undefined} />;
  } else if (effectiveFileId && !thumbFailed) {
    content = (
      <img
        src={googleService.driveThumbnailUrl(effectiveFileId, thumb)}
        alt={alt}
        className={className}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
        onError={() => setThumbFailedFor(effectiveFileId)}
      />
    );
  } else if (needsRelink && onNeedsRelink && effectiveFileId) {
    content = (
      <div className="relative w-full h-full">
        {fallback}
        <button
          onClick={(e) => { e.stopPropagation(); onNeedsRelink(effectiveFileId); }}
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/50 text-white rounded-xl gap-1"
          title="Re-link from Google Drive"
        >
          <i className="fa-brands fa-google-drive text-sm"></i>
          <span className="text-[10px] font-bold">Re-link</span>
        </button>
      </div>
    );
  } else if (fallbackUrl && !loadError) {
    content = (
      <img
        src={fallbackUrl}
        alt={alt}
        className={className}
        loading={lazy ? 'lazy' : undefined}
        onError={() => setLoadError(true)}
      />
    );
  }

  return <span ref={containerRef} className={`block ${containerClassName || ''}`}>{content}</span>;
};

export default ArtworkImage;
