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
