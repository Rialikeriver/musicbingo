const urlsByKey = new Map<string, string>();

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\\/g, '/');
}

export function setSessionMediaUrl(key: string, url: string): void {
  if (!key || !url) return;
  const norm = normalizeKey(key);
  const base = normalizeKey(key.split(/[\\/]/).pop() ?? key);

  for (const k of [norm, base]) {
    if (!k) continue;
    const prev = urlsByKey.get(k);
    if (prev && prev !== url && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }
    urlsByKey.set(k, url);
  }
}

export function attachFileToTrackSession(
  file: File,
  track?: { id?: string; filePath?: string; title?: string; artist?: string }
): string {
  const url = URL.createObjectURL(file);
  setSessionMediaUrl(file.name, url);
  if (track?.filePath) setSessionMediaUrl(track.filePath, url);
  if (track?.id) setSessionMediaUrl(track.id, url);
  if (track?.title && track?.artist) {
    setSessionMediaUrl(`${track.artist} - ${track.title}`, url);
  }
  return url;
}

export function getSessionMediaUrl(track?: {
  id?: string;
  filePath?: string;
  previewUrl?: string;
  title?: string;
  artist?: string;
}): string | undefined {
  if (!track) return undefined;
  if (track.previewUrl && /^(https?:|blob:|file:|media:\/\/)/i.test(track.previewUrl)) {
    return track.previewUrl;
  }

  const candidates: string[] = [];
  if (track.id) candidates.push(normalizeKey(track.id));
  if (track.filePath) {
    if (/^(https?:|blob:|file:|media:\/\/)/i.test(track.filePath)) {
      return track.filePath;
    }
    candidates.push(normalizeKey(track.filePath));
    const base = normalizeKey(track.filePath.split(/[\\/]/).pop() ?? track.filePath);
    if (base) candidates.push(base);
  }
  if (track.title && track.artist) {
    candidates.push(normalizeKey(`${track.artist} - ${track.title}`));
  }

  for (const key of candidates) {
    const hit = urlsByKey.get(key);
    if (hit) return hit;
  }

  // Fallback match by title or artist if file was imported with a different path format
  const titleLower = track.title?.trim().toLowerCase();
  if (titleLower && titleLower.length > 2) {
    for (const [k, url] of urlsByKey.entries()) {
      if (k.includes(titleLower)) return url;
    }
  }

  return undefined;
}