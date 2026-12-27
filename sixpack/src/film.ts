export interface FilmTrack {
  id: string;
  title: string;
  aliases: string[];
}

interface ClipOptions {
  start?: number;
  seconds: number;
}

interface Playback {
  video: HTMLVideoElement;
  url: string;
  controller: AbortController;
  timeout?: ReturnType<typeof setTimeout>;
}

const videoExtension = /\.(mp4|m4v|webm|mov|ogv|ogg|mkv|avi|mpeg|mpg|3gp)$/i;

function normalizeTitle(title: string) {
  return title.toLocaleLowerCase('de').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

function copyTrack(track: FilmTrack): FilmTrack {
  return { ...track, aliases: [...track.aliases] };
}

function titleFromFilename(filename: string) {
  return filename.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim().slice(0, 160) || 'Unbekannter Film';
}

export class LocalFilmProvider {
  #entries = new Map<string, { track: FilmTrack; file: File }>();
  #keys = new Set<string>();
  #usedIds = new Set<string>();
  #usedTitles = new Set<string>();
  #active?: Playback;

  get tracks(): readonly FilmTrack[] {
    return [...this.#entries.values()].map(({ track }) => copyTrack(track));
  }

  get remainingTracks(): readonly FilmTrack[] {
    return this.tracks.filter(track => !this.#usedIds.has(track.id) && !this.#usedTitles.has(normalizeTitle(track.title)));
  }

  async importFiles(files: Iterable<File> | ArrayLike<File> | null) {
    let added = 0;
    let skipped = 0;
    for (const file of Array.from(files ?? [])) {
      const key = JSON.stringify([file.name, file.size, file.lastModified]);
      const genericType = !file.type || file.type === 'application/octet-stream' || file.type === 'application/ogg';
      const supported = file.type.startsWith('video/') || (genericType && videoExtension.test(file.name));
      if (!file.size || !supported || this.#keys.has(key)) {
        skipped += 1;
        continue;
      }

      const id = `film-${this.#entries.size + 1}`;
      this.#keys.add(key);
      this.#entries.set(id, { file, track: { id, title: titleFromFilename(file.name), aliases: [] } });
      added += 1;
    }
    return { added, skipped };
  }

  update(id: string, fields: { title?: string; aliases?: string[] }) {
    const entry = this.#entries.get(id);
    if (!entry) return;
    if (fields.title !== undefined) entry.track.title = fields.title.trim().slice(0, 160) || entry.track.title;
    if (fields.aliases === undefined) return;
    const seen = new Set([normalizeTitle(entry.track.title)]);
    entry.track.aliases = [];
    for (const alias of fields.aliases) {
      const display = alias.trim().slice(0, 160);
      const key = normalizeTitle(display);
      if (!key || seen.has(key)) continue;
      entry.track.aliases.push(display);
      seen.add(key);
      if (entry.track.aliases.length >= 24) break;
    }
  }

  pick(): FilmTrack | undefined {
    const remaining = this.remainingTracks;
    const track = remaining[Math.floor(Math.random() * remaining.length)];
    if (!track) return;
    this.#usedIds.add(track.id);
    this.#usedTitles.add(normalizeTitle(track.title));
    return track;
  }

  resetHistory() {
    this.#usedIds.clear();
    this.#usedTitles.clear();
  }

  async play(id: string, video: HTMLVideoElement, { start = 0, seconds }: ClipOptions) {
    const entry = this.#entries.get(id);
    if (!entry) throw new Error('Diese Videodatei fehlt auf dem Fernseher.');
    if (!Number.isFinite(start) || start < 0 || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error('Der gewählte Filmausschnitt ist ungültig.');
    }

    this.stop();
    const url = URL.createObjectURL(entry.file);
    const playback: Playback = { video, url, controller: new AbortController() };
    this.#active = playback;
    const { signal } = playback.controller;
    const beforeLoad = () => {
      for (const track of Array.from(video.textTracks)) track.mode = 'disabled';
    };
    const close = () => { if (this.#active === playback) this.stop(); };
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.controls = false;
    video.disablePictureInPicture = true;
    video.disableRemotePlayback = true;
    video.loop = false;
    video.hidden = true;
    beforeLoad();
    video.textTracks.addEventListener('addtrack', beforeLoad, { signal });
    video.addEventListener('timeupdate', () => {
      if (video.currentTime >= start + seconds) close();
    }, { signal });
    video.addEventListener('ended', close, { signal });

    try {
      const metadata = this.#waitForMetadata(video, signal);
      video.src = url;
      await metadata;
      if (signal.aborted) return;
      if (Number.isFinite(video.duration) && start >= video.duration) {
        throw new Error('Dieser Ausschnitt beginnt hinter dem Ende der Videodatei.');
      }
      beforeLoad();
      video.currentTime = start;
      video.hidden = false;
      await video.play();
      if (signal.aborted) return;
      playback.timeout = setTimeout(close, Math.min(seconds * 1000, 2_147_483_647));
      video.addEventListener('error', close, { signal });
    } catch (error) {
      if (signal.aborted) return;
      close();
      if (error instanceof DOMException) {
        throw new Error(error.name === 'NotAllowedError'
          ? 'Die Videowiedergabe ist blockiert. Aktiviere die Wiedergabe am Fernseher.'
          : 'Diese Videodatei kann der Fernseher nicht abspielen. Versuche ein MP4-Video mit H.264.', { cause: error });
      }
      throw error;
    }
  }

  stop() {
    const playback = this.#active;
    if (!playback) return;
    this.#active = undefined;
    playback.controller.abort();
    clearTimeout(playback.timeout);
    const { video, url } = playback;
    video.hidden = true;
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }

  #waitForMetadata(video: HTMLVideoElement, signal: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        video.removeEventListener('loadedmetadata', loaded);
        video.removeEventListener('error', failed);
      };
      const loaded = () => { cleanup(); resolve(); };
      const failed = () => {
        cleanup();
        reject(new Error('Diese Videodatei kann der Fernseher nicht öffnen. Versuche ein MP4-Video mit H.264.'));
      };
      const cancel = () => { cleanup(); resolve(); };
      const timeout = setTimeout(failed, 10_000);
      signal.addEventListener('abort', cancel, { once: true });
      video.addEventListener('loadedmetadata', loaded, { once: true });
      video.addEventListener('error', failed, { once: true });
    });
  }
}
