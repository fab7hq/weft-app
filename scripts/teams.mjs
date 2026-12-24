// Copy the sample teams Weft's desktop app and this app must read alike, from a weft checkout into the tests.
// WEFT names the checkout; ../weft by default.
import { cpSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const weft = resolve(process.env.WEFT ?? '../weft');
rmSync('web/test/teams', { recursive: true, force: true });
cpSync(resolve(weft, 'crates/weft-proto/tests/fixtures/teams'), 'web/test/teams', { recursive: true });
console.log(`sample teams from ${weft}`);
