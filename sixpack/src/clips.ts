export const clipSteps = [
  { seconds: 1, points: 400, window: 10 },
  { seconds: 2, points: 300, window: 11 },
  { seconds: 4, points: 200, window: 13 },
  { seconds: 8, points: 100, window: 17 },
] as const;

export type ClipSource = { aliases: string[] } & (
  { id: string; start: number } | { clues: [string, string, string, string] }
);

export interface ClipGuess {
  stage: number;
  text: string;
}

function cleanTitle(text: string): string {
  return text.toLowerCase().replace(/ß/g, 'ss').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

export function clipResult(guesses: ClipGuess[], aliases: string[]) {
  const valid = new Set(aliases.map(cleanTitle).filter(Boolean));
  const winner = guesses.find(guess => valid.has(cleanTitle(guess.text)));
  return { points: winner ? clipSteps[winner.stage].points : 0, text: winner?.text ?? guesses[guesses.length-1]?.text ?? '' };
}
