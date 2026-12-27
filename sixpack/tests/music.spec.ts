import { expect, test } from '@playwright/test';

function silentWav() {
  const silence = Buffer.alloc(800, 128); // 100 ms of unsigned 8-bit PCM.
  const bytes = Buffer.alloc(44);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length + silence.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24);
  bytes.writeUInt32LE(8000, 28);
  bytes.writeUInt16LE(1, 32);
  bytes.writeUInt16LE(8, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(silence.length, 40);
  return Buffer.concat([bytes, silence]);
}

test('plays an imported TV track without exposing its metadata before reveal', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      return play.call(this).then(() => { window.dispatchEvent(new Event('test-media-playing')); });
    };
    window.addEventListener('test-media-playing', () => {
      const current = Number(document.documentElement.dataset.played ?? 0);
      document.documentElement.dataset.played = String(current + 1);
    });
  });
  await page.goto('/?simulate=1');
  await page.getByText('Ton und eigene Musik', { exact: true }).click();
  await page.getByRole('button', { name: 'Ton und Moderation aktivieren' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-played', '1');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'Prüfband - Testaufnahme (1998).wav', mimeType: 'audio/wav', buffer: silentWav() },
  ]);
  await expect(page.getByRole('status')).toContainText('1 Titel geladen');
  await page.getByLabel('Musikkategorie').selectOption('90er');
  await page.getByLabel('Spielabend').selectOption('free');
  await page.getByRole('combobox', { name: 'Spiel', exact: true }).selectOption('music-year');
  await page.getByRole('button', { name: 'Show starten' }).click();
  await expect(page.getByText('Prüfband · Testaufnahme', { exact: true })).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-played', '2');
  await expect(page.getByRole('heading', { name: 'Hört den Titel und schätzt das Erscheinungsjahr.', exact: true })).toBeVisible();
  await expect(page.locator('.question')).not.toContainText('1998');
});

test('Zeitspur plays unpublished tracks and grows to a scored, sorted board', async ({ context, page: tv }) => {
  await tv.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      return play.call(this).then(() => {
        const node = document.documentElement;
        node.dataset.played = String(Number(node.dataset.played || 0) + 1);
      });
    };
  });
  const room = 'SIMZEITSPUR';
  await tv.goto('/?tv='+room);
  await tv.getByText('Ton und eigene Musik', { exact: true }).click();
  await tv.getByRole('button',{name:'Ton und Moderation aktivieren'}).click();
  await expect(tv.locator('html')).toHaveAttribute('data-played','1');
  await tv.locator('input[type=file]').setInputFiles([
    { name: 'Band - Bandprobe A (1998).wav', mimeType: 'audio/wav', buffer: silentWav() },
    { name: 'Band - Bandprobe B (1998).wav', mimeType: 'audio/wav', buffer: silentWav() },
    { name: 'Band - Bandprobe C (2012).wav', mimeType: 'audio/wav', buffer: silentWav() },
  ]);
  await expect(tv.getByText('3 Songs mit Jahr bereit')).toBeVisible();

  const phones=[];
  for (const name of ['Mika','Kim','Robin']) {
    const phone=await context.newPage();
    await phone.goto((await tv.getByRole('link',{name:'Beitrittslink'}).getAttribute('href'))!);
    await phone.getByLabel('Dein Name').fill(name);
    await phone.getByRole('button',{name:/Raum beitreten/}).click();
    await expect(phone.getByRole('heading',{name:'In der Runde.'})).toBeVisible();
    phones.push(phone);
  }
  const lead=phones[0];
  await expect(lead.getByLabel('Spielabend')).toHaveValue('music');
  await lead.getByRole('button',{name:/Show starten/}).click();

  let matchedYear=false;
  for (let round=1;round<=2;round++) {
    await expect(lead.locator('.time-input button').first()).toBeVisible();
    const card=await tv.locator('sixpack-app').evaluate(element=>(element as any).current);
    const phone=await lead.locator('sixpack-app').evaluate(element=>(element as any).state);
    expect(phone.card).not.toHaveProperty('track');
    expect(phone.card).not.toHaveProperty('accepted');
    expect(phone.timeline).toHaveLength(round);
    await expect(tv.locator('.time-board')).not.toContainText(card.track.title);
    if(round===1) {
      await expect(tv.locator('html')).toHaveAttribute('data-played','2');
      await lead.getByRole('button',{name:'Song noch einmal abspielen'}).click();
      await expect(tv.locator('html')).toHaveAttribute('data-played','3');
    }
    matchedYear ||= card.accepted.length===2;
    await Promise.all(phones.map((phone,i)=>phone.locator('.time-input button').nth(card.accepted[i%card.accepted.length]).click()));
    await expect(tv.getByRole('heading',{name:card.track.title+' · '+card.track.year})).toBeVisible();
    const status=await tv.locator('sixpack-app').evaluate(element=>(element as any).state);
    const years=status.timeline.map((track:{year:number})=>track.year);
    expect(years).toEqual([...years].sort());
    expect(years).toHaveLength(round+1);
    expect(status.players.every((player:{points:number})=>player.points===round*100)).toBe(true);
    await lead.getByRole('button',{name:'Nächste Runde'}).click();
  }
  expect(matchedYear).toBe(true);
  await expect(tv.getByText('SIEGEREHRUNG',{exact:true})).toBeVisible();
});
