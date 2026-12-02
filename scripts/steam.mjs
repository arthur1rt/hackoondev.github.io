import { rename, rm, writeFile } from 'node:fs/promises';

const platforms = { windows: 'Windows', mac: 'macOS', linux: 'Linux' };
const assetBase = 'https://shared.akamai.steamstatic.com/store_item_assets/';

async function fetchSteamJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    throw new Error(`Steam returned HTTP ${response.status} for ${url.pathname}${url.search}.`);
  }
  return response.json();
}

async function probeSteamMedia(url) {
  const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10_000) });
  if (response.status === 429 || response.status >= 500) {
    throw new Error(`Steam returned HTTP ${response.status} for trailer media ${url.pathname}.`);
  }
  return response;
}

async function fetchTrailer(movie, highlights) {
  if (!Number.isSafeInteger(movie?.id) || movie.id <= 0) return null;

  // The storefront API returns adaptive streams, while Steam also serves progressive MP4s.
  const videoDirectory = `https://cdn.akamai.steamstatic.com/steam/apps/${movie.id}/`;
  const candidates = [movie.mp4?.max ?? `${videoDirectory}movie_max.mp4`,
    movie.mp4?.['480'] ?? `${videoDirectory}movie480.mp4`];
  const highlight = highlights.find(item => item.screenshot_full?.startsWith(`${movie.id}/`));
  const poster = highlight?.trailer_url_format?.includes('${FILENAME}')
    ? new URL(highlight.trailer_url_format.replace('${FILENAME}', highlight.screenshot_full), assetBase).href
    : movie.thumbnail;
  for (const candidate of candidates) {
    const url = new URL(candidate);
    url.protocol = 'https:';
    const response = await probeSteamMedia(url);
    if (response.ok && response.headers.get('content-type')?.startsWith('video/mp4')) {
      return { mp4: url.href, poster };
    }
  }
  if (typeof movie.hls_h264 === 'string' && movie.hls_h264.startsWith('https://')) {
    const url = new URL(movie.hls_h264);
    const response = await probeSteamMedia(url);
    if (response.ok && response.headers.get('content-type')?.toLowerCase().includes('mpegurl')) {
      return { hls: url.href, poster };
    }
  }
  return null;
}

async function fetchAppDetails(appId, language = 'en') {
  const url = new URL('https://store.steampowered.com/api/appdetails');
  url.search = new URLSearchParams({ appids: appId, cc: 'us', l: language });
  return (await fetchSteamJson(url))[appId];
}

async function fetchDemoTrailer(demoAppId) {
  if (!Number.isSafeInteger(demoAppId) || demoAppId <= 0) return null;
  const result = await fetchAppDetails(demoAppId);
  const demo = result?.data;
  if (!result?.success || demo?.type !== 'demo' || demo.steam_appid !== demoAppId || !demo.movies?.length) {
    return null;
  }
  const [item] = await fetchStoreItems([demoAppId], { include_trailers: true });
  const trailer = await fetchTrailer(demo.movies[0], item?.trailers?.highlights ?? []);
  return trailer ? { ...trailer, demoAppId } : null;
}

async function fetchApp(appId, highlights) {
  const [result, brazilian] = await Promise.all([
    fetchAppDetails(appId),
    fetchAppDetails(appId, 'brazilian').catch(() => null),
  ]);
  const app = result?.data;
  if (!result?.success || app?.type !== 'game' || app.steam_appid !== appId ||
      !app.name || typeof app.short_description !== 'string' || !app.short_description.trim() ||
      typeof app.release_date?.coming_soon !== 'boolean' ||
      typeof app.release_date.date !== 'string' || !app.developers?.length ||
      !app.genres?.length || !app.platforms) {
    throw new Error(`Steam returned incomplete game data for app ${appId}.`);
  }

  const screenshots = app.screenshots ?? [];
  if (!Array.isArray(screenshots) || screenshots.some(shot =>
    typeof shot?.path_full !== 'string' || !shot.path_full.startsWith('https://') ||
    typeof shot.path_thumbnail !== 'string' || !shot.path_thumbnail.startsWith('https://')
  )) {
    throw new Error(`Steam returned incomplete screenshots for app ${appId}.`);
  }
  const demoAppId = app.demos?.[0]?.appid ?? null;
  const trailer = await fetchTrailer(app.movies?.[0], highlights) ?? await fetchDemoTrailer(demoAppId);
  const shortDescription = app.short_description.trim();
  const translated = brazilian?.data?.short_description;
  const shortDescriptionPt = typeof translated === 'string' ? translated.trim() : '';
  return {
    title: app.name,
    shortDescription,
    shortDescriptionPt: shortDescriptionPt && shortDescriptionPt !== shortDescription ? shortDescriptionPt : undefined,
    developer: app.developers.join(', '),
    releaseDate: app.release_date.date,
    released: !app.release_date.coming_soon,
    freeToPlay: app.is_free,
    platforms: Object.keys(platforms).filter(key => app.platforms[key]).map(key => platforms[key]),
    genres: app.genres.map(genre => genre.description),
    demoAppId,
    trailer,
    screenshots: screenshots.map(({ path_full, path_thumbnail }) => ({
      full: path_full,
      thumbnail: path_thumbnail,
    })),
  };
}

async function fetchStoreItems(appIds, dataRequest) {
  const store = new URL('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/');
  store.searchParams.set('input_json', JSON.stringify({
    ids: appIds.map(appid => ({ appid })),
    context: { country_code: 'US', language: 'english' },
    data_request: dataRequest,
  }));
  const items = (await fetchSteamJson(store)).response?.store_items;
  if (!Array.isArray(items)) throw new Error('Steam returned incomplete storefront data.');
  return items;
}

async function fetchStoreMetadata(projects) {
  const appIds = projects.map(({ appId }) => appId);
  const tagCatalog = new URL('https://api.steampowered.com/IStoreService/GetMostPopularTags/v1/?language=english');
  const [items, catalog] = await Promise.all([
    fetchStoreItems(appIds, { include_assets: true, include_tag_count: 6, include_trailers: true }),
    fetchSteamJson(tagCatalog),
  ]);
  if (!Array.isArray(catalog.response?.tags)) {
    throw new Error('Steam returned incomplete tag names.');
  }

  const tagNames = new Map(catalog.response.tags.map(({ tagid, name }) => [tagid, name]));
  const itemsByApp = new Map(items.map(item => [item.appid, item]));
  const metadata = new Map();
  for (const { appId } of projects) {
    const { assets, tags, trailers } = itemsByApp.get(appId) ?? {};
    if (!assets?.asset_url_format?.includes('${FILENAME}') || !assets.library_capsule || !Array.isArray(tags)) {
      throw new Error(`Steam returned incomplete artwork or tag data for app ${appId}.`);
    }

    const assetUrl = filename => new URL(assets.asset_url_format.replace('${FILENAME}', filename), assetBase).href;
    const artwork = key => {
      const filename = assets[key];
      if (!filename) return undefined;
      const source = { standard: assetUrl(filename) };
      const retina = assets[`${key}_2x`];
      if (retina) source.retina = assetUrl(retina);
      return source;
    };
    metadata.set(appId, {
      libraryCapsule: artwork('library_capsule'),
      mainCapsule: artwork('main_capsule'),
      libraryHero: artwork('library_hero'),
      tags: tags.map(({ tagid }) => tagNames.get(tagid)).filter(Boolean),
      highlights: trailers?.highlights ?? [],
    });
  }
  return metadata;
}

export async function refreshSteam(projects, snapshotPath) {
  const metadata = await fetchStoreMetadata(projects);
  const snapshot = {};
  for (const { appId } of projects) {
    const { highlights, ...store } = metadata.get(appId);
    snapshot[appId] = { ...await fetchApp(appId, highlights), ...store };
  }

  const temporaryPath = new URL(`${snapshotPath.pathname}.${process.pid}.tmp`, snapshotPath);
  try {
    await writeFile(temporaryPath, `${JSON.stringify(snapshot, null, 2)}\n`);
    await rename(temporaryPath, snapshotPath);
  } finally {
    await rm(temporaryPath, { force: true });
  }
  console.log(`Refreshed Steam data for ${projects.length} projects.`);
  return snapshot;
}
