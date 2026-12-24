import { defineConfig, devices } from '@playwright/test';

// The web app against the real Worker and a local D1 under `wrangler dev`,
// over HTTPS as on weft.getfab7.com: WebKit sends the
// Secure session cookie only there. Chromium in each profile's size and
// touch, and the phone again on WebKit.
// Chromium registers a service worker on the test certificate only when told to trust it.
const trusting = { launchOptions: { args: ['--ignore-certificate-errors'] } };
const as = (name: keyof typeof devices) => ({ ...devices[name], ...trusting, browserName: 'chromium' as const, defaultBrowserType: 'chromium' as const });

// One server per checkout: a worktree sets E2E_PORT so two can test at once.
const PORT = Number(process.env.E2E_PORT ?? 8788);
const STATE = `.wrangler/e2e-${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  // The dark sheet, as the cards draw it, unless a test asks for the light; `SHEET=light` draws every screen so.
  use: { baseURL: `https://localhost:${PORT}`, serviceWorkers: 'allow', ignoreHTTPSErrors: true, colorScheme: process.env.SHEET === 'light' ? 'light' : 'dark' },
  projects: [
    { name: 'iphone', use: as('iPhone 15'), testIgnore: /(desktop-push|layout|gallery)\.spec/ },
    { name: 'ipad', use: as('iPad Pro 11'), testMatch: /(shell|layout)\.spec/ },
    // Safari's engine: the same phone tests on WebKit, the browser an iPhone really has.
    { name: 'iphone-webkit', use: devices['iPhone 15'], testIgnore: /(desktop-push|layout|gallery)\.spec/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...trusting }, testIgnore: /(desktop-push|layout|gallery)\.spec/ },
    // Notifications need the whole browser, which the default headless shell is not.
    { name: 'desktop-push', use: { ...devices['Desktop Chrome'], ...trusting, channel: 'chromium' }, testMatch: /desktop-push\.spec/ },
    // `npm run gallery`: every web screen at its card's frame, less the card's
    // status bar (41 px) or browser bar (46 px): the room the page has.
    { name: 'gallery-phone', use: { ...as('iPhone 15'), viewport: { width: 390, height: 803 } }, testMatch: /gallery\.spec/ },
    { name: 'gallery-desktop', use: { ...devices['Desktop Chrome'], ...trusting, viewport: { width: 1280, height: 754 } }, testMatch: /gallery\.spec/ },
  ],
  webServer: {
    command:
      `node e2e/dev-vars.mjs && npx vite build web && npx wrangler d1 migrations apply weft --local --persist-to ${STATE} && npx wrangler dev --port ${PORT} --inspector-port ${PORT + 1000} --local-protocol https --persist-to ${STATE}`,
    url: `https://localhost:${PORT}/`,
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
