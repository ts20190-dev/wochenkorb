import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../src/engine';

async function readState(page: Page) {
  return page.locator('sixpack-app').evaluate(element => ({
    state: (element as Element & { state: GameState }).state,
    now: Date.now(),
  }));
}

test('six bots play a complete two-hour show', async ({ page }, testInfo) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', error => pageErrors.push(error));
  await page.addInitScript(() => {
    let seed = 134957;
    Math.random = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  await page.goto('/?simulate=1');
  await expect(page.getByAltText('QR-Code zum Beitreten')).toBeVisible();
  await expect(page.locator('.mini-phone')).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath('tv-simulator.png'), fullPage: true, animations: 'disabled' });
  await page.getByLabel('Simulation').selectOption('auto');
  await page.getByLabel('Dauer').selectOption('120');
  await page.getByRole('button', { name: /Show starten/ }).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 01');

  const started = await readState(page);
  expect(started.state.duration).toBe(120);
  expect(started.state.showUntil - started.now).toBeGreaterThan(7_190_000);

  const phases = new Set<string>();
  const games = new Set<string>();
  const firstRounds = new Map<number,string>();
  let snapshot = started;
  for (let step = 0; step < 1400 && snapshot.state.phase !== 'final'; step++) {
    const { state, now } = snapshot;
    phases.add(state.phase);
    if (state.card) {
      games.add(state.card.game);
      firstRounds.set(state.round,state.card.game);
    }
    const target = state.phase === 'play' && state.submitted.length === 0
      ? Math.min(state.until, Math.max(state.starts + 1250, now + 1300))
      : state.until;
    await page.clock.fastForward(Math.max(target - now + 220, 220));
    snapshot = await readState(page);
  }

  expect([...phases]).toEqual(expect.arrayContaining(['ready', 'play', 'reveal']));
  expect(firstRounds.get(1)).toBe('clip-song');
  expect(firstRounds.get(2)).toBe('clip-film');
  expect(firstRounds.get(3)).toBe('likely');
  expect(['reflex','stop','stroop','memory']).toContain(firstRounds.get(4));
  expect(['charades','draw','taboo','mission']).toContain(firstRounds.get(6));
  expect(games.size).toBeGreaterThanOrEqual(12);
  expect([...games].filter(game=>['funny','quiz','estimate','film','nostalgia','timeline','risk','boolean','higher','image'].includes(game))).toEqual([]);
  expect(snapshot.now).toBeGreaterThanOrEqual(started.state.showUntil);
  expect(snapshot.now - started.state.showUntil).toBeLessThan(90_000);
  expect(snapshot.state.round).toBeGreaterThan(40);
  expect(snapshot.state.players.some(player => player.points > 0)).toBe(true);
  await expect(page.getByText('SIEGEREHRUNG')).toBeVisible();
  await expect(page.locator('.podium .person')).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath('tv-finale.png'), fullPage: true, animations: 'disabled' });
  expect(pageErrors).toEqual([]);
});

test('step-by-step simulator keeps the question visible while reading and after reveal', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.clock.install();
  await page.goto('/?simulate=1');
  await expect(page.getByLabel('Simulation')).toHaveValue('step');
  await page.getByRole('button',{name:/Show starten/}).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 01');
  await page.clock.fastForward(3800);
  const question=page.locator('.question h1');
  await expect(question).toHaveText('Welcher Song ist das?');
  const prompt=await question.innerText();
  await page.clock.fastForward(90000);
  await expect(question).toHaveText(prompt);
  await expect(page.locator('.media-hints li')).toHaveCount(1);
  await expect(page.getByRole('link',{name:'Auf YouTube suchen'})).toHaveCount(0);
  for (let hints=2; hints<=4; hints++) {
    await page.getByRole('button',{name:'Bots antworten lassen'}).click();
    await expect(page.locator('.media-hints li')).toHaveCount(hints);
    const {state}=await readState(page);
    expect(state.card).not.toHaveProperty('answer');
    expect(state.card).not.toHaveProperty('clip');
  }
  await page.getByRole('button',{name:'Bots antworten lassen'}).click();
  await expect(page.getByText('AUFLÖSUNG',{exact:true})).toBeVisible();
  await expect(page.locator('.sim-prompt')).toHaveText(prompt);
  await expect(page.locator('.sim-prompt')).toBeInViewport();
  const {state: revealed}=await readState(page);
  const link=page.getByRole('link',{name:'Auf YouTube suchen'});
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('target','_blank');
  const youtube=new URL((await link.getAttribute('href'))!);
  expect(youtube.origin).toBe('https://www.youtube.com');
  expect(youtube.searchParams.get('search_query')).toContain(revealed.reveal?.answer);

  await page.clock.fastForward(20000);
  await expect(page.locator('.sim-prompt')).toHaveText(prompt);
  await page.getByRole('button',{name:'Weiter',exact:true}).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 02 · Film erkennen');
});

test('Bluff still offers anonymous voting without the punchline game', async ({page}) => {
  await page.clock.install();
  await page.goto('/?simulate=1');
  await page.getByLabel('Spielabend').selectOption('free');
  const games=page.getByRole('combobox',{name:'Spiel',exact:true});
  await games.selectOption('bluff');
  await expect(games.getByRole('option',{name:'Beste Pointe',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:/Show starten/}).click();
  await expect(page.locator('.roundhead')).toContainText('Bluff');
  await page.clock.fastForward(3800);
  await page.getByRole('button',{name:'Bots antworten lassen'}).click();
  await expect(page.getByRole('heading',{name:'Stimmt jetzt ab'})).toBeVisible();
  await page.getByRole('button',{name:'Bots abstimmen lassen'}).click();
  await expect(page.getByText('AUFLÖSUNG',{exact:true})).toBeVisible();
});

test('TV and six phones join, reload, score and keep private prompts out of common state', async ({
  page: tv,
  context,
}, testInfo) => {
  const errors: Error[] = [];
  tv.on('pageerror', error => errors.push(error));
  const code = 'SIM' + randomBytes(4).toString('hex').toUpperCase();
  const names = ['Alex', 'Robin', 'Mika', 'Kira', 'Pia', 'Kim'];
  const phones: Page[] = [];
  await tv.setViewportSize({ width: 1440, height: 900 });
  await tv.clock.install();
  await tv.goto(`/?tv=${code}`);
  const qr = tv.getByAltText('QR-Code zum Beitreten');
  await expect(qr).toBeVisible();
  const joinPath = await tv.getByRole('link', { name: 'Beitrittslink' }).getAttribute('href');
  expect(joinPath).toMatch(new RegExp(`join=${code}$`));

  for (const [index, name] of names.entries()) {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    phone.on('pageerror', error => errors.push(error));
    phones.push(phone);
    await phone.goto(joinPath!);
    await phone.getByLabel('Dein Name').fill(name);
    if (index === 0) {
      await phone.getByRole('button', { name: '🦊' }).click();
      await phone.getByRole('button', { name: 'Mint' }).click();
    }
    await phone.getByRole('button', { name: /Raum beitreten/ }).click();
    await expect(phone.getByRole('heading', { name: 'In der Runde.' })).toBeVisible();
  }
  await expect(tv.getByText('6 von 12 Plätzen · mindestens 3 Spieler')).toBeVisible();
  await expect(phones[0].getByText('SPIELLEITUNG', { exact: true })).toBeVisible();
  await expect(phones[1].getByText('SPIELLEITUNG', { exact: true })).toHaveCount(0);
  await tv.screenshot({ path: testInfo.outputPath('tv-lobby.png'), fullPage: true, animations: 'disabled' });
  const lead = phones[0];
  await lead.getByLabel('Spielabend').selectOption('free');
  await expect(lead.getByRole('option',{name:'Beste Pointe',exact:true})).toHaveCount(0);
  await lead.getByRole('combobox', { name: 'Spiel', exact: true }).selectOption('quiz');
  await lead.getByRole('button', { name: 'Show starten' }).click();
  await expect(lead.getByRole('heading', { name: 'Mach dich bereit.' })).toBeVisible();
  await tv.clock.fastForward(3800);

  const question = await tv.locator('.question h1').innerText();
  const expectedAnswer = question.includes('Sn') ? 'Zinn' : 'München';
  const wrongAnswer = expectedAnswer === 'Zinn' ? 'Silber' : 'Dresden';
  await expect(lead.getByRole('heading', { name: question, exact: true })).toBeVisible();
  const before = (await readState(lead)).state;
  expect(before.card).not.toHaveProperty('answer');
  expect(before.card).not.toHaveProperty('explanation');
  expect(before.reveal).toBeUndefined();
  await lead.screenshot({ path: testInfo.outputPath('smartphone-quiz.png'), fullPage: true, animations: 'disabled' });

  await phones[5].goto('about:blank');
  await expect(tv.locator('.standings .person')).toHaveCount(6);
  await phones[5].goto(joinPath!);
  await expect(phones[5].getByRole('heading', { name: question, exact: true })).toBeVisible();
  await expect(phones[5].locator('.playerline')).toContainText('Kim');
  await expect(tv.locator('.standings .person')).toHaveCount(6);

  await lead.getByLabel(/Joker einsetzen/).check();
  await lead.getByRole('button', { name: expectedAnswer, exact: true }).click();
  await expect(lead.getByText('Eingabe gespeichert')).toBeVisible();
  await expect(tv.getByText('1 / 6 Antworten')).toBeVisible();
  for (const phone of phones.slice(1)) await phone.getByRole('button', { name: wrongAnswer, exact: true }).click();
  await expect(tv.getByText('AUFLÖSUNG')).toBeVisible();
  await expect(tv.getByRole('heading', { name: expectedAnswer })).toBeVisible();
  await expect(lead.getByText('200 Punkte in dieser Runde')).toBeVisible();
  await expect(phones[1].getByText('0 Punkte in dieser Runde')).toBeVisible();

  await lead.getByRole('combobox', { name: 'Spiel', exact: true }).selectOption('charades');
  await lead.getByRole('button', { name: 'Nächste Runde' }).click();
  await expect(lead.getByRole('heading', { name: 'Mach dich bereit.' })).toBeVisible();
  await tv.clock.fastForward(3800);
  const privatePrompt=await tv.locator('sixpack-app').evaluate(element=>(element as Element & { current: {prompt:string} }).current.prompt);
  expect(privatePrompt).toMatch(/^\p{L}+$/u);
  await expect(phones[1].locator('.secret')).toContainText(privatePrompt);
  await expect(tv.getByText(privatePrompt,{exact:true})).toHaveCount(0);
  for (const [index, phone] of phones.entries()) {
    if (index !== 1) await expect(phone.locator('.secret')).toHaveCount(0);
    const { state } = await readState(phone);
    expect(JSON.stringify(state)).not.toContain(privatePrompt);
  }
  await phones[1].screenshot({ path: testInfo.outputPath('smartphone-geheimbegriff.png'), fullPage: true, animations: 'disabled' });

  await lead.getByLabel('Wer hat richtig geraten?').selectOption({ label: names[2] });
  await lead.getByRole('button', { name: 'Runde werten' }).click();
  await expect(tv.getByRole('heading', { name: privatePrompt, exact: true })).toBeVisible();
  await expect(phones[1].locator('.secret')).toHaveCount(0);
  await expect(phones[1].getByText('100 Punkte in dieser Runde')).toBeVisible();
  await expect(phones[2].getByText('100 Punkte in dieser Runde')).toBeVisible();

  await lead.getByRole('button', { name: 'Show beenden' }).click();
  await expect(tv.getByText('SIEGEREHRUNG')).toBeVisible();
  await expect(lead.getByText('Du hast 200 Punkte gesammelt.')).toBeVisible();
  await lead.getByRole('button', { name: 'Abstimmen' }).click();
  await expect(lead.getByText('Deine Stimme ist gespeichert.')).toBeVisible();
  expect(errors).toEqual([]);
});
