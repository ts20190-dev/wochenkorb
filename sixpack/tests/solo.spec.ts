import { expect, test, type Page } from '@playwright/test';

async function hitTargets(page: Page, count: number) {
  await page.getByRole('button',{name:'Zieljagd starten'}).click();
  for(let i=0;i<count;i++) await page.getByRole('button',{name:'Leuchtendes Feld'}).click();
  await expect(page.getByText(count+' Treffer',{exact:true})).toBeVisible();
  await page.clock.fastForward(8300);
}

test('standalone solo starts a timed target game without typing answers', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('link',{name:/Alleine spielen/}).click();
  await expect(page.getByRole('heading',{name:'Solo spielen'})).toBeVisible();
  await expect(page.getByLabel('Veranstalterschlüssel')).toHaveCount(0);
  await page.getByRole('button',{name:/Solo starten/}).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 1 · Zieljagd');
  await page.clock.fastForward(3800);
  await expect(page.getByLabel('Deine Antwort')).toHaveCount(0);
  await hitTargets(page,5);
  await expect(page.getByText('50 Punkte in dieser Runde')).toBeVisible();
  await page.getByRole('button',{name:'Nächste Runde'}).click();
  await expect(page.locator('.roundhead')).toContainText('RUNDE 2 · Reaktionsduell');
  await page.clock.fastForward(3800);
  await expect(page.getByRole('button',{name:'BUZZ!'})).toBeVisible();
});

test('one controller can play the target game in the existing TV room', async ({context,page:tv}) => {
  await tv.clock.install();
  await tv.goto('/?tv=SIMSOLOTV');
  await expect(tv.getByAltText('QR-Code zum Beitreten')).toBeVisible();
  const phone=await context.newPage();
  await phone.clock.install();
  await phone.goto((await tv.getByRole('link',{name:'Beitrittslink'}).getAttribute('href'))!);
  await phone.getByLabel('Dein Name').fill('Mika');
  await phone.getByRole('button',{name:/Raum beitreten/}).click();
  await expect(tv.getByText('1 von 12 Plätzen · Solo am Handy starten')).toBeVisible();
  await phone.getByRole('button',{name:/Solo starten/}).click();
  await expect(tv.locator('.roundhead')).toContainText('RUNDE 01 · Zieljagd');
  await tv.clock.fastForward(3800);
  await hitTargets(phone,4);
  await expect(phone.getByText('40 Punkte in dieser Runde')).toBeVisible();
  await expect(tv.getByText('AUFLÖSUNG')).toBeVisible();
});
