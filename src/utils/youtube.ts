export interface ParsedYouTubeVideo {
  videoId: string;
  isShort: boolean;
  canonicalUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeVideo | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const normalizedInput = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let videoId = '';
  let isShort = false;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    videoId = seg;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments[0] === 'watch' || parsed.searchParams.has('v')) {
      videoId = parsed.searchParams.get('v') ?? '';
    } else if (segments[0] === 'shorts' && segments[1]) {
      videoId = segments[1];
      isShort = true;
    } else if (
      (segments[0] === 'embed' ||
        segments[0] === 'live' ||
        segments[0] === 'v') &&
      segments[1]
    ) {
      videoId = segments[1];
    }
  } else {
    return null;
  }

  if (!YOUTUBE_ID_REGEX.test(videoId)) {
    return null;
  }

  return {
    videoId,
    isShort,
    canonicalUrl: isShort
      ? `https://www.youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
}

export interface ParsedBulkVideoItem {
  videoId: string;
  isShort: boolean;
  canonicalUrl: string;
  thumbnailUrl: string;
  caption: string;
}

export interface BulkVideoParseResult {
  items: ParsedBulkVideoItem[];
  invalidLines: string[];
}

export function parseBulkVideoInput(rawText: string): BulkVideoParseResult {
  const lines = rawText.split(/\r?\n/);
  const items: ParsedBulkVideoItem[] = [];
  const invalidLines: string[] = [];

  let currentItem: ParsedBulkVideoItem | null = null;
  let pendingBracketBuffer: string | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (pendingBracketBuffer !== null && currentItem) {
      const closeIdx = trimmed.indexOf(']');
      if (closeIdx !== -1) {
        const tail = trimmed.slice(0, closeIdx).trim();
        const combined = tail
          ? `${pendingBracketBuffer} ${tail}`
          : pendingBracketBuffer;
        currentItem.caption = combined.trim().slice(0, 300);
        pendingBracketBuffer = null;
      } else if (trimmed) {
        pendingBracketBuffer = `${pendingBracketBuffer} ${trimmed}`;
      }
      continue;
    }

    if (!trimmed) continue;

    const ytMatch = trimmed.match(
      /(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\S*/i
    );

    if (ytMatch) {
      const parsed = parseYouTubeUrl(ytMatch[0]);
      if (parsed) {
        if (currentItem) {
          items.push(currentItem);
        }
        currentItem = {
          videoId: parsed.videoId,
          isShort: parsed.isShort,
          canonicalUrl: parsed.canonicalUrl,
          thumbnailUrl: parsed.thumbnailUrl,
          caption: '',
        };
        const rest = trimmed
          .slice((ytMatch.index ?? 0) + ytMatch[0].length)
          .trim();
        const inlineBracket = rest.match(/\[([\s\S]*?)\]/);
        if (inlineBracket) {
          currentItem.caption = inlineBracket[1].trim().slice(0, 300);
        }
      } else {
        if (currentItem) {
          items.push(currentItem);
          currentItem = null;
        }
        invalidLines.push(trimmed);
      }
      continue;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      if (currentItem) {
        items.push(currentItem);
        currentItem = null;
      }
      invalidLines.push(trimmed);
      continue;
    }

    if (currentItem) {
      if (trimmed.startsWith('[')) {
        const closeIdx = trimmed.indexOf(']');
        if (closeIdx !== -1) {
          currentItem.caption = trimmed.slice(1, closeIdx).trim().slice(0, 300);
        } else {
          pendingBracketBuffer = trimmed.slice(1).trim();
        }
      } else {
        const bracketMatch = trimmed.match(/\[([\s\S]*?)\]/);
        if (bracketMatch) {
          currentItem.caption = bracketMatch[1].trim().slice(0, 300);
        } else if (!currentItem.caption) {
          currentItem.caption = trimmed.slice(0, 300);
        }
      }
    } else {
      invalidLines.push(trimmed);
    }
  }

  if (pendingBracketBuffer !== null && currentItem) {
    currentItem.caption = pendingBracketBuffer.trim().slice(0, 300);
  }
  if (currentItem) {
    items.push(currentItem);
  }

  return { items, invalidLines };
}
