import { CardImage } from '../types';

/**
 * Compresses an uploaded image file using an offscreen canvas so it fits
 * comfortably in free localStorage + Supabase JSONB storage.
 */
export async function compressUploadedImage(
  file: File,
  maxDimension = 900,
  quality = 0.76
): Promise<CardImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Invalid image file: ${file.name}`));
    el.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      url: dataUrl,
      name: file.name,
      source: 'Upload',
      license: 'User Upload',
      revealAfterAnswer: false,
    };
  }

  ctx.drawImage(img, 0, 0, width, height);
  const compressedUrl = canvas.toDataURL('image/webp', quality);
  const finalUrl = compressedUrl.startsWith('data:image/webp')
    ? compressedUrl
    : canvas.toDataURL('image/jpeg', quality);

  return {
    url: finalUrl,
    name: file.name,
    source: 'Upload',
    license: 'User Upload',
    revealAfterAnswer: false,
  };
}

function stripHtml(html: string | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').trim();
}

async function searchWikimediaCommons(query: string, limit = 3): Promise<CardImage[]> {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}` +
    `&gsrlimit=${limit}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900` +
    `&format=json&origin=*`;

  const res = await fetch(url);
  if (!res.ok) return [];
  const json = await res.json();
  const pages = json?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];

  const results: CardImage[] = [];
  for (const page of Object.values(pages) as Record<string, unknown>[]) {
    const infoArr = page.imageinfo as Record<string, unknown>[] | undefined;
    const info = infoArr?.[0];
    if (!info) continue;
    const imgUrl = (info.thumburl as string) || (info.url as string);
    if (!imgUrl) continue;
    const meta = (info.extmetadata as Record<string, { value?: string }> | undefined) || {};
    const license =
      stripHtml(meta.LicenseShortName?.value) ||
      stripHtml(meta.License?.value) ||
      'Wikimedia License';
    const author = stripHtml(meta.Artist?.value);
    const title = typeof page.title === 'string' ? page.title.replace(/^File:/, '') : query;

    results.push({
      url: imgUrl,
      name: title,
      source: 'Wikimedia Commons',
      license,
      author: author || undefined,
      sourceUrl: (info.descriptionurl as string) || undefined,
      revealAfterAnswer: true,
    });
    if (results.length >= limit) break;
  }
  return results;
}

async function searchOpenverse(query: string, limit = 3): Promise<CardImage[]> {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${limit}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const json = await res.json();
  const items = Array.isArray(json?.results) ? json.results : [];

  return items.slice(0, limit).map((item: Record<string, unknown>) => {
    const licenseCode = String(item.license || 'cc').toUpperCase();
    const licenseVer = item.license_version ? ` ${item.license_version}` : '';
    return {
      url: String(item.thumbnail || item.url || ''),
      name: String(item.title || query),
      source: 'Openverse',
      license: `${licenseCode}${licenseVer}`.trim(),
      author: item.creator ? String(item.creator) : undefined,
      sourceUrl: item.foreign_landing_url ? String(item.foreign_landing_url) : undefined,
      revealAfterAnswer: true,
    };
  }).filter((img: CardImage) => Boolean(img.url));
}

/**
 * Searches Wikimedia Commons and Openverse in parallel and returns up to 3 suggestions.
 * Never throws; returns [] if nothing is found or network fails.
 */
export async function searchFreeImages(query: string): Promise<CardImage[]> {
  const q = query.trim();
  if (!q) return [];

  const [wikiRes, openverseRes] = await Promise.allSettled([
    searchWikimediaCommons(q, 3),
    searchOpenverse(q, 3),
  ]);

  const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : [];
  const openverse = openverseRes.status === 'fulfilled' ? openverseRes.value : [];

  // Interleave up to 3 unique results
  const combined: CardImage[] = [];
  const seenUrls = new Set<string>();
  const maxLen = Math.max(wiki.length, openverse.length);

  for (let i = 0; i < maxLen && combined.length < 3; i++) {
    for (const candidate of [wiki[i], openverse[i]]) {
      if (candidate && !seenUrls.has(candidate.url) && combined.length < 3) {
        seenUrls.add(candidate.url);
        combined.push(candidate);
      }
    }
  }

  return combined;
}
