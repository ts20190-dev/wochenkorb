import test from 'node:test';
import assert from 'node:assert/strict';
import {departments} from '../app/engine.js';
import {mealPicture,productDepartment,productPicture} from '../app/product-images.js';
import {barcodeImageURL} from '../app/capture.js';

test('Artikelmotive unterscheiden frische Zutaten, Gewürze und Haushaltswaren',()=>{
  assert.equal(productDepartment('Äpfel'),departments[0]);
  assert.equal(productDepartment('Tomatenmark'),departments[3]);
  assert.equal(productDepartment('Paprika edelsüß gemahlen'),departments[3]);
  assert.equal(productDepartment('Paprikapulver'),departments[3]);
  assert.equal(productDepartment('Tiefkühl-Hähnchen'),departments[4]);
  assert.equal(productDepartment('Weichspüler'),departments[6]);
  assert.notDeepEqual(productPicture('Nudeln'),productPicture('Milch'));
});

test('Fehlende Fotos haben ein eigenes Motiv für die Abteilung oder für Rezepte',()=>{
  const generic=productPicture('Unbekannter Artikel');
  assert.equal(generic.sheet,'essentials');
  assert.notDeepEqual(generic,productPicture('Unbekannter Artikel',departments[6]));
  assert.notDeepEqual(generic,mealPicture('Testgericht ohne Foto'));
  assert.notDeepEqual(mealPicture('Testgericht ohne Foto'),mealPicture('Nudelsuppe'));
});

test('Barcodes dürfen nur Bilder von der Open Food Facts Bilderdomain übernehmen',()=>{
  const image='https://images.openfoodfacts.org/images/products/123/front_de.200.jpg';
  assert.equal(barcodeImageURL(image),image);
  assert.equal(barcodeImageURL('https://images.openfoodfacts.org.example.org/images/products/123.jpg'),'');
  assert.equal(barcodeImageURL('http://images.openfoodfacts.org/images/products/123.jpg'),'');
  assert.equal(barcodeImageURL('https://images.openfoodfacts.org/123.jpg'),'');
});
