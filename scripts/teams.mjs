// Copy what Weft's desktop app and this app must read and do alike, from a weft checkout into the tests: the sample
// teams, and the cases of places, acts, menus and dialogs. WEFT names the checkout; ../weft by default.
import { cpSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const fixtures = resolve(process.env.WEFT ?? '../weft', 'crates/weft-proto/tests/fixtures');
rmSync('web/test/teams', { recursive: true, force: true });
cpSync(resolve(fixtures, 'teams'), 'web/test/teams', { recursive: true });
cpSync(resolve(fixtures, 'apps/cases.json'), 'e2e/fixtures/cases.json');
console.log(`sample teams and cases from ${fixtures}`);
