import { expect, test } from '@playwright/test';
import type { GameState } from '../src/engine';

test('phone host invites guests, plays a film and earns points as a player', async ({ context, page: host }) => {
  await host.setViewportSize({ width: 390, height: 844 });
  await host.clock.install();
  await host.goto('/?host=SIMHANDY');
  await host.getByLabel('Dein Name').fill('Mika');
  await host.getByRole('button',{name:/Runde vorbereiten/}).click();
  await expect(host.getByText('SPIELLEITUNG',{exact:true})).toBeVisible();
  await expect(host.getByAltText('QR-Code zum Beitreten')).toBeVisible();

  await host.getByText('Eigene Filme fürs Clip-Duell',{exact:true}).click();
  await host.getByLabel('Videodateien auswählen').setInputFiles('tests/fixtures/clip-test.webm');
  await expect(host.getByText('1 Filme geladen, 0 übersprungen.')).toBeVisible();
  const join=(await host.getByRole('link',{name:'Beitrittslink'}).getAttribute('href'))!;
  const guests=[];
  for(const name of ['Kim','Robin']) {
    const phone=await context.newPage();
    await phone.setViewportSize({width:390,height:844});
    await phone.goto(join);
    await phone.getByLabel('Dein Name').fill(name);
    await phone.getByRole('button',{name:/Raum beitreten/}).click();
    await expect(phone.getByRole('heading',{name:'In der Runde.'})).toBeVisible();
    guests.push(phone);
  }
  await expect(host.getByText('3 von 12 Plätzen besetzt.')).toBeVisible();
  await expect(host.getByLabel('Spielabend')).toHaveValue('clips');
  await host.getByRole('button',{name:/Show starten/}).click();
  await expect(host.getByRole('heading',{name:'Mach dich bereit.'})).toBeVisible();
  await host.clock.fastForward(3800);
  await expect(host.getByLabel('Filmausschnitt')).toBeVisible();
  await expect(guests[0].getByText('Schaut auf das Gastgeber-Handy.')).toBeVisible();
  await expect(guests[0].getByLabel('Filmausschnitt')).toHaveCount(0);
  for(const page of [host,...guests]) {
    await page.getByLabel('Deine Antwort').fill('clip-test');
    await page.getByRole('button',{name:'Einreichen'}).click();
    await expect(page.getByText('✓ Eingabe gespeichert')).toBeVisible();
  }
  await host.getByRole('button',{name:'Ausschnitt auflösen'}).click();
  await expect(host.getByText('400 Punkte in dieser Runde')).toBeVisible();
  const state=await host.locator('sixpack-app').evaluate(element=>(element as Element & {state:GameState}).state);
  expect(state.players.map(({name,points})=>[name,points])).toEqual([['Mika',400],['Kim',400],['Robin',400]]);
  await host.getByRole('button',{name:'Nächste Runde'}).click();
  await expect(host.getByText('SIEGEREHRUNG',{exact:true})).toBeVisible();
});
