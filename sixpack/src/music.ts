export const musicCategories = [
  '70er', '80er', '90er', '2000er', '2010er', '2020er',
  'Rock', 'Pop', 'Schlager', 'Ballermann', 'Eurodance', 'Techno',
  'Deutschrap', 'One-Hit-Wonder', 'Jugendhits',
] as const;

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  year?: number;
  genre?: string;
}

export interface ClipOptions {
  start?: number;
  seconds?: number;
}

export interface MusicProvider {
  readonly tracks: readonly MusicTrack[];
  unlock(): Promise<void>;
  play(id: string, options?: ClipOptions): Promise<void>;
  stop(): void;
}

type Tags = Partial<Omit<MusicTrack, 'id'>>;
type TagKey = 'title' | 'artist' | 'year' | 'genre';

const utf8 = new TextDecoder();
const validExtension = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|mp4|aif|aiff|webm)$/i;
const infoKeys: Record<string, TagKey> = {
  TITLE: 'title', ARTIST: 'artist', DATE: 'year', YEAR: 'year',
  ORIGINALDATE: 'year', ORIGINALYEAR: 'year', GENRE: 'genre',
  TT2: 'title', TIT2: 'title', TP1: 'artist', TPE1: 'artist',
  TYE: 'year', TYER: 'year', TDRC: 'year', TDOR: 'year', TORY: 'year',
  TCO: 'genre', TCON: 'genre',
  INAM: 'title', IART: 'artist', ICRD: 'year', IGNR: 'genre',
  '©nam': 'title', '©ART': 'artist', aART: 'artist', '©day': 'year', '©gen': 'genre',
};

const originalDates = new Set(['ORIGINALYEAR', 'ORIGINALDATE', 'TDOR', 'TORY']);
const genreNames: Record<string, string> = {
  '8': 'Jazz', '9': 'Metal', '13': 'Pop', '16': 'Reggae', '17': 'Rock',
  '18': 'Techno', '20': 'Alternative', '21': 'Ska', '25': 'Euro-Techno',
  '31': 'Trance', '37': 'Sound Clip', '51': 'Techno-Industrial',
  '52': 'Electronic', '57': 'Comedy', '58': 'Cult', '87': 'Rock & Roll',
  '125': 'Dance Hall', '131': 'Indie', '135': 'Beat',
};

function view(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function syncsafe(data: Uint8Array, start: number) {
  return data[start] * 2 ** 21 + data[start + 1] * 2 ** 14 + data[start + 2] * 128 + data[start + 3];
}

function decode(bytes: Uint8Array, encoding: string) {
  return new TextDecoder(encoding).decode(bytes).replace(/\0.*$/s, '').trim();
}

function setTag(tags: Tags, name: string, rawValue: string) {
  const key = infoKeys[name];
  const value = rawValue.trim().slice(0, 160);
  if (!key || !value) return;
  if (key === 'year') {
    const year = Number(/\b(?:18|19|20)\d{2}\b/.exec(value)?.[0]);
    if (year && (!tags.year || originalDates.has(name))) tags.year = year;
    return;
  }
  if (key === 'genre') {
    const id3Number = /^(?:\((\d+)\)|(\d+)$)/.exec(value);
    tags.genre ||= id3Number ? genreNames[id3Number[1] || id3Number[2]] : value;
    return;
  }
  tags[key] ||= value;
}

function readId3(bytes: Uint8Array, tags: Tags) {
  const version = bytes[3];
  if (bytes.length < 10 || (version !== 2 && version !== 3 && version !== 4)) return;
  const end = Math.min(10 + syncsafe(bytes, 6), bytes.length);
  const extended = (bytes[5] & 0x40) !== 0;
  if (extended && (version === 2 || end < 14)) return;
  const numbers = view(bytes);
  const header = version === 2 ? 6 : 10;
  let offset = 10;
  if (extended) offset += version === 3 ? 4 + numbers.getUint32(10) : syncsafe(bytes, 10);
  while (offset + header <= end) {
    const id = ascii(bytes, offset, version === 2 ? 3 : 4);
    if (!/^[A-Z\d]{3,4}$/.test(id)) break;
    const size = version === 2
      ? bytes[offset + 3] * 65536 + numbers.getUint16(offset + 4)
      : version === 3 ? numbers.getUint32(offset + 4) : syncsafe(bytes, offset + 4);
    const start = offset + header;
    const frameEnd = start + size;
    const flags = version === 2 ? 0 : bytes[offset + 9];
    const unsupported = version === 3 ? flags & 0xe0 : flags & 0x4d;
    if (size < 1 || frameEnd > end) break;
    if (infoKeys[id] && !unsupported) {
      let data = bytes.subarray(start, frameEnd);
      if ((bytes[5] & 0x80) !== 0 || (version === 4 && (flags & 2) !== 0)) {
        data = data.filter((byte, index) => byte !== 0 || data[index - 1] !== 0xff);
      }
      const encoding = ['windows-1252', 'utf-16le', 'utf-16be', 'utf-8'][data[0]];
      if (encoding) {
        const bigEndianBom = data[0] === 1 && data[1] === 0xfe && data[2] === 0xff;
        setTag(tags, id, decode(data.subarray(1), bigEndianBom ? 'utf-16be' : encoding));
      }
    }
    offset = frameEnd;
  }
}

function readVorbisComments(bytes: Uint8Array, offset: number, tags: Tags) {
  const numbers = view(bytes);
  if (offset + 8 > bytes.length) return;
  offset += 4 + numbers.getUint32(offset, true);
  if (offset + 4 > bytes.length) return;
  const count = numbers.getUint32(offset, true);
  offset += 4;
  for (let index = 0; index < count && offset + 4 <= bytes.length; index += 1) {
    const size = numbers.getUint32(offset, true);
    offset += 4;
    if (offset + size > bytes.length) break;
    const entry = utf8.decode(bytes.subarray(offset, offset + size));
    const divider = entry.indexOf('=');
    if (divider > 0) setTag(tags, entry.slice(0, divider).toUpperCase(), entry.slice(divider + 1));
    offset += size;
  }
}

function readFlac(bytes: Uint8Array, tags: Tags) {
  const numbers = view(bytes);
  for (let offset = 4; offset + 4 <= bytes.length;) {
    const type = bytes[offset] & 0x7f;
    const last = (bytes[offset] & 0x80) !== 0;
    const size = bytes[offset + 1] * 65536 + numbers.getUint16(offset + 2);
    const end = offset + 4 + size;
    if (end > bytes.length) return;
    if (type === 4) {
      readVorbisComments(bytes.subarray(offset + 4, end), 0, tags);
      return;
    }
    if (last) return;
    offset = end;
  }
}

function readOgg(bytes: Uint8Array, tags: Tags) {
  let chunks: Uint8Array[] = [];
  let size = 0;
  let packetCount = 0;
  for (let offset = 0; offset + 27 <= bytes.length && packetCount < 3;) {
    if (ascii(bytes, offset, 4) !== 'OggS') return;
    const segments = bytes[offset + 26];
    const table = offset + 27;
    let start = table + segments;
    if (start > bytes.length) return;
    for (let index = 0; index < segments; index += 1) {
      const length = bytes[table + index];
      if (start + length > bytes.length) return;
      chunks.push(bytes.subarray(start, start + length));
      size += length;
      start += length;
      if (length === 255) continue;
      const packet = new Uint8Array(size);
      let cursor = 0;
      for (const chunk of chunks) {
        packet.set(chunk, cursor);
        cursor += chunk.length;
      }
      if (ascii(packet, 0, 8) === 'OpusTags') {
        readVorbisComments(packet, 8, tags);
        return;
      }
      if (packet[0] === 3 && ascii(packet, 1, 6) === 'vorbis') {
        readVorbisComments(packet, 7, tags);
        return;
      }
      chunks = [];
      size = 0;
      if (++packetCount >= 3) return;
    }
    offset = start;
  }
}

async function readRiff(file: Blob, tags: Tags) {
  let budget = 2048;
  for (let offset = 12; offset + 8 <= file.size && budget > 0; budget -= 1) {
    const header = new Uint8Array(await file.slice(offset, offset + 8).arrayBuffer());
    const size = view(header).getUint32(4, true);
    const start = offset + 8;
    const end = start + size;
    if (end > file.size) return;
    if (ascii(header, 0, 4) === 'LIST' && size >= 4 && size <= 1_048_576) {
      const list = new Uint8Array(await file.slice(start, end).arrayBuffer());
      if (ascii(list, 0, 4) === 'INFO') {
        const numbers = view(list);
        for (let entry = 4; entry + 8 <= list.length;) {
          const length = numbers.getUint32(entry + 4, true);
          const dataEnd = entry + 8 + length;
          if (dataEnd > list.length) break;
          setTag(tags, ascii(list, entry, 4), decode(list.subarray(entry + 8, dataEnd), 'windows-1252'));
          entry = dataEnd + length % 2;
        }
      }
    }
    offset = end + size % 2;
  }
}

async function readMp4(file: Blob, tags: Tags) {
  // The moov atom may follow a large mdat atom. Read only headers while seeking.
  const path = ['moov', 'udta', 'meta', 'ilst'];
  let budget = 2048;
  async function walk(start: number, end: number, depth: number): Promise<void> {
    for (let offset = start; offset + 8 <= end && budget > 0;) {
      budget -= 1;
      const header = new Uint8Array(await file.slice(offset, Math.min(end, offset + 16)).arrayBuffer());
      const numbers = view(header);
      const atomType = ascii(header, 4, 4);
      const size32 = numbers.getUint32(0);
      if (size32 === 1 && header.length < 16) return;
      const size = size32 === 1 ? Number(numbers.getBigUint64(8)) : size32 || end - offset;
      const data = offset + (size32 === 1 ? 16 : 8);
      const next = offset + size;
      if (next < data || next > end || !Number.isSafeInteger(next)) return;
      if (atomType === path[depth]) {
        await walk(data + (atomType === 'meta' ? 4 : 0), next, depth + 1);
      } else if (depth === path.length && infoKeys[atomType] && next - data >= 16) {
        const payload = new Uint8Array(await file.slice(data, Math.min(next, data + 4096)).arrayBuffer());
        if (ascii(payload, 4, 4) === 'data') {
          const payloadView = view(payload);
          const length = payloadView.getUint32(0);
          if (length >= 16) {
            const type = payloadView.getUint32(8);
            if (type === 1 || type === 2) {
              setTag(tags, atomType, decode(payload.subarray(16, length), type === 1 ? 'utf-8' : 'utf-16be'));
            }
          }
        }
      }
      offset = next;
    }
  }
  await walk(0, file.size, 0);
}

export async function readMusicMetadata(file: File): Promise<Tags> {
  const tags: Tags = {};
  const head = new Uint8Array(await file.slice(0, 2_097_152).arrayBuffer());
  const signature = ascii(head, 0, 4);
  if (signature.startsWith('ID3')) readId3(head, tags);
  if (signature === 'fLaC') readFlac(head, tags);
  if (signature === 'OggS') readOgg(head, tags);
  if (signature === 'RIFF' && ascii(head, 8, 4) === 'WAVE') await readRiff(file, tags);
  if (ascii(head, 4, 4) === 'ftyp') await readMp4(file, tags);
  if (file.size >= 128 && /\.mp3$/i.test(file.name)) {
    const tail = new Uint8Array(await file.slice(file.size - 128).arrayBuffer());
    if (ascii(tail, 0, 3) === 'TAG') {
      setTag(tags, 'TITLE', decode(tail.subarray(3, 33), 'windows-1252'));
      setTag(tags, 'ARTIST', decode(tail.subarray(33, 63), 'windows-1252'));
      setTag(tags, 'YEAR', decode(tail.subarray(93, 97), 'windows-1252'));
      setTag(tags, 'GENRE', String(tail[127]));
    }
  }
  return tags;
}

function fromFilename(filename: string): Tags {
  const base = filename.replace(/\.[^.]+$/, '');
  const match = /^(.+?)\s+[–—-]\s+(.+)$/.exec(base);
  if (!match) return { title: base };
  const date = /\s+\(((?:18|19|20)\d{2})\)$/.exec(match[2]);
  return {
    artist: match[1],
    title: date ? match[2].slice(0, date.index) : match[2],
    year: date ? Number(date[1]) : undefined,
  };
}

function normalize(text: string) {
  return text.toLocaleLowerCase('de').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

export function matchesMusicCategory(track: MusicTrack, category: string) {
  const decade = /^(?:19)?([789]0)er$|^((?:20)\d0)er$/.exec(category);
  if (decade) {
    const first = decade[2] ? Number(decade[2]) : 1900 + Number(decade[1]);
    return track.year !== undefined && track.year >= first && track.year < first + 10;
  }
  return !!track.genre && track.genre.split(/[,;|\/]/).some(genre => normalize(genre).includes(normalize(category)));
}

// A tiny silent PCM file lets the browser authorize playback on this media element
// during the initial interaction. The same element is reused for every round.
function silence() {
  const bytes = new Uint8Array(844);
  const fields = view(bytes);
  for (const [at, text] of [[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']] as const) {
    for (let index = 0; index < text.length; index += 1) bytes[at + index] = text.charCodeAt(index);
  }
  fields.setUint32(4, 836, true);
  fields.setUint32(16, 16, true);
  fields.setUint16(20, 1, true);
  fields.setUint16(22, 1, true);
  fields.setUint32(24, 8000, true);
  fields.setUint32(28, 8000, true);
  fields.setUint16(32, 1, true);
  fields.setUint16(34, 8, true);
  fields.setUint32(40, 800, true);
  bytes.fill(128, 44);
  return new Blob([bytes], { type: 'audio/wav' });
}

export class LocalMusicProvider implements MusicProvider {
  #entries = new Map<string, { track: MusicTrack; file: File }>();
  #used = new Set<string>();
  #audio?: HTMLAudioElement;
  #url?: string;
  #timer?: ReturnType<typeof setTimeout>;
  #unlock?: Promise<void>;
  #fileKeys = new Set<string>();

  get tracks(): readonly MusicTrack[] {
    return [...this.#entries.values()].map(({ track }) => ({ ...track }));
  }

  get remainingTracks(): readonly MusicTrack[] {
    return this.tracks.filter(track => !this.#used.has(this.#repeatKey(track)));
  }

  async importFiles(files: Iterable<File> | ArrayLike<File> | null) {
    let added = 0;
    let skipped = 0;
    for (const file of Array.from(files ?? [])) {
      const fileKey = JSON.stringify([file.name, file.size, file.lastModified]);
      if (!file.size || this.#fileKeys.has(fileKey) || (!file.type.startsWith('audio/') && !validExtension.test(file.name))) {
        skipped += 1;
        continue;
      }
      // Reserve before awaiting to deduplicate concurrent file selections.
      this.#fileKeys.add(fileKey);
      const tags = await readMusicMetadata(file).catch(() => ({} as Tags));
      const fallback = fromFilename(file.name);
      const id = `track-${this.#entries.size + 1}`;
      this.#entries.set(id, {
        file,
        track: {
          id, title: tags.title || fallback.title || 'Unbekannter Titel',
          artist: tags.artist || fallback.artist || '',
          year: tags.year ?? fallback.year,
          genre: tags.genre,
        },
      });
      added += 1;
    }
    return { added, skipped };
  }

  update(id: string, fields: Tags) {
    const entry = this.#entries.get(id);
    if (!entry) return;
    if (typeof fields.title === 'string') entry.track.title = fields.title.trim().slice(0, 160) || entry.track.title;
    if (typeof fields.artist === 'string') entry.track.artist = fields.artist.trim().slice(0, 160);
    if (typeof fields.genre === 'string') entry.track.genre = fields.genre.trim().slice(0, 160) || undefined;
    if ('year' in fields && (fields.year === undefined || (Number.isInteger(fields.year) && fields.year >= 1800 && fields.year <= 2099))) {
      entry.track.year = fields.year;
    }
  }

  pick(
    count = 1,
    category?: string,
    accept: (track: MusicTrack) => boolean = () => true,
    distinctBy?: (track: MusicTrack) => string | number | undefined,
  ) {
    const eligible = this.remainingTracks.filter(track =>
      (!category || matchesMusicCategory(track, category)) && accept(track));

    const result: MusicTrack[] = [];
    const selected = new Set<string>();
    const groups = new Set<string | number | undefined>();
    while (eligible.length && result.length < count) {
      const [track] = eligible.splice(Math.floor(Math.random() * eligible.length), 1);
      const key = this.#repeatKey(track);
      if (selected.has(key)) continue;
      if (distinctBy) {
        const group = distinctBy(track);
        if (groups.has(group)) continue;
        groups.add(group);
      }
      selected.add(key);
      result.push(track);
    }
    if (result.length !== count) return [];
    for (const key of selected) this.#used.add(key);
    return result;
  }

  resetHistory() {
    this.#used.clear();
  }

  unlock() {
    if (!this.#unlock) {
      const audio = this.#getAudio();
      const url = URL.createObjectURL(silence());
      this.#url = url;
      audio.src = url;
      this.#unlock = audio.play().catch(() => {
        this.#unlock = undefined;
        throw new Error('Ton konnte nicht aktiviert werden. Bitte am Fernseher erneut auf „Ton aktivieren“ drücken.');
      }).finally(() => {
        if (this.#url === url) this.stop();
      });
    }
    return this.#unlock;
  }

  async play(id: string, { start = 0, seconds = 15 }: ClipOptions = {}) {
    const entry = this.#entries.get(id);
    if (!entry) throw new Error('Diese Audiodatei fehlt auf dem Fernseher.');
    if (!Number.isFinite(start) || start < 0 || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error('Der gewählte Musikausschnitt ist ungültig.');
    }
    this.stop();
    const audio = this.#getAudio();
    const url = URL.createObjectURL(entry.file);
    this.#url = url;
    audio.src = url;
    audio.currentTime = start;
    try {
      await audio.play();
      if (this.#url === url) this.#timer = setTimeout(() => this.stop(), seconds * 1000);
    } catch (error) {
      if (this.#url !== url) return;
      this.stop();
      const blocked = error instanceof DOMException && error.name === 'NotAllowedError';
      throw new Error(blocked
        ? 'Bitte zuerst am Fernseher auf „Ton aktivieren“ drücken.'
        : 'Diese Audiodatei kann der Fernseher nicht abspielen. Versuche eine MP3-Datei.', { cause: error });
    }
  }

  stop() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (this.#audio) {
      this.#audio.pause();
      this.#audio.removeAttribute('src');
      this.#audio.load();
    }
    if (this.#url) URL.revokeObjectURL(this.#url);
    this.#url = undefined;
  }

  #getAudio() {
    this.#audio ??= new Audio();
    return this.#audio;
  }

  #repeatKey(track: MusicTrack) {
    return JSON.stringify([normalize(track.title), normalize(track.artist)]);
  }
}
