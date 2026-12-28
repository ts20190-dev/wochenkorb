import type { ClipSource } from './clips';

export interface RevealedTrack { title: string; artist: string; year: number }

export interface Card {
  id: string;
  game: string;
  prompt: string;
  options?: string[];
  answer?: number | string;
  accepted?: number[];
  track?: RevealedTrack;
  clip?: ClipSource;
  explanation?: string;
  adult?: boolean;
  duration?: number;
  image?: string;
  ink?: string;
}
export function isPlayableCard(card: Card): boolean {
  return card.game !== 'funny' && (card.game !== 'charades' || /^\p{L}+$/u.test(card.prompt));
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
  points: number;
  team: number;
  joker: boolean;
  favorite?: string;
}
export type Phase = 'lobby' | 'ready' | 'play' | 'vote' | 'reveal' | 'final';
export type Input = 'choice' | 'number' | 'sort' | 'person' | 'text' | 'stage' | 'reflex' | 'stop' | 'memory' | 'target';
export const games: Record<string, [string, Input, string]> = {
  quiz: ['Allgemeinwissen', 'choice', 'Wählt die richtige Antwort auf eurem Handy.'],
  estimate: ['Schätz mal!', 'number', 'Die kleinste Abweichung gewinnt.'],
  boolean: ['Wahr oder falsch?', 'choice', 'Entscheidet, ob die Aussage stimmt.'],
  higher: ['Höher oder niedriger?', 'choice', 'Vergleicht die gesuchte Zahl mit dem angegebenen Wert.'],
  timeline: ['Zeitmaschine', 'sort', 'Tippt die Ereignisse vom ältesten zum neuesten an.'],
  image: ['Pixel für Pixel', 'choice', 'Das Bild wird klarer. Wer erkennt es?'],
  film: ['Film & Serien', 'choice', 'Licht aus, Filmwissen an.'],
  nostalgia: ['Damals war’s', 'choice', 'Erinnert euch an die 90er und 2000er.'],
  vote: ['Wer von uns?', 'person', 'Tippt auf die Person, auf die der Satz am besten passt.'],
  likely: ['Wer würde am ehesten?', 'person', 'Stimmt für die Person, der ihr die Aktion am ehesten zutraut.'],
  personal: ['Wie gut kennt ihr euch?', 'person', 'Überlegt, wer aus eurer Runde am besten passt.'],
  majority: ['Mehrheit gewinnt', 'choice', 'Punkte gibt es für die beliebteste Antwort.'],
  dilemma: ['Entscheide dich', 'choice', 'Trefft eure Wahl. Danach wird diskutiert.'],
  funny: ['Beste Pointe', 'text', 'Schreibt eine kurze Pointe. Danach stimmt ihr ohne Namen über die Antworten ab.'],
  bluff: ['Bluff!', 'text', 'Erfindet eine glaubwürdige Antwort. Danach sucht ihr die echte.'],
  quote: ['Wer hat das gesagt?', 'person', 'Findet heraus, von wem der eingeblendete Satz stammt.'],
  truths: ['Zwei Wahrheiten, eine Lüge', 'choice', 'Zwei Aussagen stimmen, eine ist erfunden. Findet die Lüge.'],
  undercover: ['Undercover', 'person', 'Gebt reihum Hinweise zum Geheimwort. Ratet dann, wer ein anderes Wort hatte.'],
  target: ['Zieljagd', 'target', 'Tippt acht Sekunden lang auf das leuchtende Feld. Jeder Treffer bringt Punkte.'],
  reflex: ['Reaktionsduell', 'reflex', 'Wartet auf LOS. Ein Frühstart zählt als Fehlversuch.'],
  stop: ['Genau zehn', 'stop', 'Startet eure Uhr und stoppt sie möglichst genau nach zehn Sekunden.'],
  stroop: ['Farbe schlägt Wort', 'choice', 'Wählt die Schriftfarbe. Der Wortlaut soll euch ablenken.'],
  memory: ['Zahlen im Kopf', 'memory', 'Merkt euch die Ziffernfolge. Sie verschwindet nach vier Sekunden.'],
  draw: ['Zeichnen & Raten', 'stage', 'Eine Person zeichnet auf Papier. Alle anderen raten laut.'],
  charades: ['Pantomime', 'stage', 'Eine Person stellt ein einzelnes Wort stumm dar. Alle anderen raten laut.'],
  taboo: ['Sag das bloß nicht', 'stage', 'Erklärt den Begriff ohne die verbotenen Wörter. Die anderen raten laut.'],
  mission: ['Geheime Mission', 'stage', 'Die ausgewählte Person liest ihren Auftrag leise und versucht, ihn unauffällig auszuführen.'],
  risk: ['Alles auf Risiko', 'choice', 'Wählt euren Einsatz. Bei einer richtigen Antwort bekommt ihr ihn doppelt gutgeschrieben.'],
  'clip-song': ['Song erkennen', 'text', 'Tippt den Songtitel. Je früher ihr ihn erkennt, desto mehr Punkte gibt’s.'],
  'clip-film': ['Film erkennen', 'text', 'Tippt den Filmtitel. Je früher ihr ihn erkennt, desto mehr Punkte gibt’s.'],
  'music-line': ['Zeitspur', 'choice', 'Hört den Song und tippt auf seinen Platz in der Zeitspur. Bei gleichem Jahr zählen beide Seiten.'],
  'music-year': ['Hitjahr', 'number', 'Hört den Titel und schätzt das Erscheinungsjahr.'],
  'music-title': ['Titel & Interpret', 'text', 'Gebt Songtitel und Interpret ein.'],
  'music-order': ['Musik-Timeline', 'sort', 'Ordnet die Hörproben vom ältesten zum neuesten Titel.'],
  'music-earlier': ['Welcher Hit war zuerst?', 'choice', 'Wählt den früher veröffentlichten Titel.'],
  'music-buzz': ['Musik-Buzzer', 'text', 'Schickt möglichst schnell den richtigen Songtitel.'],
};
export interface Entry { value: string; at: number; boost: boolean; stake?: number }
export interface GameState {
  hostOnPhone?: boolean;
  phase: Phase;
  players: Player[];
  lead: string;
  round: number;
  until: number;
  starts: number;
  showUntil: number;
  duration: number;
  mode: string;
  teams: string;
  teamPoints: number[];
  card?: Omit<Card, 'answer' | 'accepted' | 'track' | 'clip' | 'explanation'>;
  timeline?: RevealedTrack[];
  musicCount?: number;
  replayClip?: boolean;
  clipStage?: number;
  clipHints?: string[];
  actor?: string;
  submitted: string[];
  choices: string[];
  reveal?: { answer: string; explanation: string; awards: Record<string, number>; responses: Record<string, string>; mediaSearchTerms?: string[] };
  available: string[];
}
export const targetSeconds=8;
export const maxTargetHits=80;
export const avatars = ['🪩', '🦊', '🤖', '🐸', '👾', '🦄', '🐙', '🦥', '🐯', '🐲', '😎', '👻'];
export const colors = ['#fa66bc', '#8e8bff', '#58e8c1', '#ffce67', '#5bcaff', '#ff827b'];
const normalized = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function tally(card: Card, entries: Record<string, Entry>, starts: number, solo=false): Record<string, number> {
  const submitted = Object.entries(entries);
  const input = games[card.game]?.[1];
  const smallerIsBetter = input === 'number' || input === 'stop' || input === 'reflex';
  const earliest = card.game === 'music-buzz';
  const scores = submitted.map(([id, entry]) => {
    let metric = -1;
    if (input === 'number' || input === 'stop') metric = Math.abs(Number(entry.value) - Number(card.answer));
    else if (input === 'reflex') metric = entry.at < starts ? Infinity : entry.at - starts;
    else if (card.accepted) metric = Number(card.accepted.includes(Number(entry.value)));
    else if (card.answer !== undefined) metric = Number(normalized(entry.value) === normalized(String(card.answer)));
    else metric = submitted.filter(([, other]) => other.value === entry.value).length;
    return { id, entry, metric };
  });
  const best = smallerIsBetter ? Math.min(...scores.map(s => s.metric)) : Math.max(...scores.map(s => s.metric));
  const first = Math.min(...scores.filter(s => s.metric === 1).map(s => s.entry.at));
  return Object.fromEntries(scores.map(({ id, entry, metric }) => {
    const wins = smallerIsBetter ? Number.isFinite(best) && metric === best : metric === best && metric > 0;
    const stake=entry.stake ?? 0;
    const points = input==='target' ? Number(entry.value)*10
      : solo && input==='reflex' ? Math.max(0,300-Math.round(metric/4))
      : solo && input==='stop' ? Math.max(0,200-Math.round(metric/25))
      : card.game === 'risk' ? (wins ? 2*stake : -stake) : wins && (!earliest || entry.at === first) ? 100 : 0;
    return [id, points * (entry.boost && points > 0 ? 2 : 1)];
  }));
}
export function runtimeCards(round=0): Card[] {
  const options=['Blau','Rosa','Grün','Gelb'];
  const inks=['#5bcaff','#ff77c8','#58e8c1','#ffce67'];
  const ink=Math.floor(Math.random()*options.length);
  const word=options[(ink+1+Math.floor(Math.random()*3))%options.length];
  const sequence=String(Math.floor(1000000+Math.random()*9000000));
  return [
    {id:'target-'+round,game:'target',prompt:'Trefft das leuchtende Feld!',duration:25},
    {id:'reflex-'+round,game:'reflex',prompt:'Wartet auf das Startsignal.',duration:15},
    {id:'stop-'+round,game:'stop',prompt:'Stoppt bei genau zehn Sekunden.',answer:10000,duration:25},
    {id:'stroop-'+round,game:'stroop',prompt:word.toUpperCase(),options,ink:inks[ink],answer:ink,duration:12},
    {id:'memory-'+round,game:'memory',prompt:sequence,answer:sequence,duration:18},
  ];
}

export function timelineSlots(timeline: RevealedTrack[], year: number) {
  const years=[...new Set(timeline.map(track=>track.year))].sort((a,b)=>a-b);
  const options=years.map((previous,i)=>i===0 ? 'Vor '+previous : 'Zwischen '+years[i-1]+' und '+previous);
  options.push('Nach '+years[years.length-1]);
  const before=years.filter(previous=>previous<year).length;
  return {options,accepted:years.includes(year)?[before,before+1]:[before]};
}
