import { expect, test, type Page } from '@playwright/test';

async function answerFrom(page: Page) {
  return page.locator('sixpack-app').evaluate(element=>(element as Element & {current:{answer:string}}).current.answer);
}

test('standalone solo lets one person send answers and control the clue pace', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('link',{name:/Alleine spielen/}).click();
  await expect(page.getByRole('heading',{name:'Solo spielen'})).toBeVisible();
  await expect(page.getByLabel('Veranstalterschlüssel')).toHaveCount(0);
  await page.getByRole('button',{name:/Solo starten/}).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 1 · Song erkennen');
  await page.clock.fastForward(3800);
  await expect(page.getByLabel('Hinweis 1 von 4')).toBeVisible();
  await page.getByLabel('Deine Antwort').fill(await answerFrom(page));
  await page.getByRole('button',{name:'Einreichen'}).click();
  await expect(page.getByText('400 Punkte in dieser Runde')).toBeVisible();

  await page.getByRole('button',{name:'Nächste Runde'}).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 2 · Film erkennen');
  await page.clock.fastForward(3800);
  await expect(page.getByLabel('Hinweis 1 von 4')).toBeVisible();
  await page.getByLabel('Deine Antwort').fill('Falscher Titel');
  await page.getByRole('button',{name:'Einreichen'}).click();
  await expect(page.getByText('✓ Eingabe gespeichert')).toBeVisible();
  await page.getByRole('button',{name:'Nächster Hinweis'}).click();
  await expect(page.getByLabel('Hinweis 2 von 4')).toBeVisible();
  await page.getByLabel('Deine Antwort').fill(await answerFrom(page));
  await page.getByRole('button',{name:'Einreichen'}).click();
  await expect(page.getByText('300 Punkte in dieser Runde')).toBeVisible();
  await page.getByRole('button',{name:'Show beenden'}).click();
  await expect(page.getByRole('heading',{name:'Solo beendet.'})).toBeVisible();
  await expect(page.getByText('Du hast 700 Punkte gesammelt.')).toBeVisible();
});

test('one controller can start and play solo in the existing TV room', async ({context,page:tv}) => {
  await tv.clock.install();
  await tv.goto('/?tv=SIMSOLOTV');
  await expect(tv.getByAltText('QR-Code zum Beitreten')).toBeVisible();
  const phone=await context.newPage();
  await phone.goto((await tv.getByRole('link',{name:'Beitrittslink'}).getAttribute('href'))!);
  await phone.getByLabel('Dein Name').fill('Mika');
  await phone.getByRole('button',{name:/Raum beitreten/}).click();
  await expect(tv.getByText('1 von 12 Plätzen · Solo am Handy starten')).toBeVisible();
  await phone.getByRole('button',{name:/Solo starten/}).click();
  await expect(tv.locator('.roundhead')).toContainText('RUNDE 01 · Song erkennen');
  await tv.clock.fastForward(3800);
  await expect(phone.getByLabel('Hinweis 1 von 4')).toBeVisible();
  await phone.getByLabel('Deine Antwort').fill(await answerFrom(tv));
  await phone.getByRole('button',{name:'Einreichen'}).click();
  await expect(phone.getByText('400 Punkte in dieser Runde')).toBeVisible();
  await expect(tv.getByText('AUFLÖSUNG')).toBeVisible();
});
