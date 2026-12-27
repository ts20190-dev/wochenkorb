import { createHash, randomBytes } from 'node:crypto';

const key = randomBytes(32).toString('hex');
const digest = createHash('sha256').update(key).digest('hex');
console.log('Veranstalterschlüssel für den TV. Privat speichern:');
console.log(key);
console.log('\nIm Supabase SQL Editor ausführen:');
console.log(`insert into sixpack_private.organizers(key_hash) values (decode('${digest}', 'hex')) on conflict do nothing;`);
