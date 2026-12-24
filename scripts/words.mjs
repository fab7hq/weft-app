// Copy the words Weft's desktop app and this app share, and the acts that ask
// first, from a weft checkout into the app. WEFT names the checkout; ../weft by default.
import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const weft = resolve(process.env.WEFT ?? '../weft');
copyFileSync(resolve(weft, 'crates/weft-core/words.json'), 'web/public/words.json');
copyFileSync(resolve(weft, 'crates/weft-core/asks_first.json'), 'web/src/asks_first.json');
console.log(`words.json and asks_first.json from ${weft}`);
