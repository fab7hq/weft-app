// A tablet has the desktop's layout, the list beside the agent.
import { agent, expect, row, test } from './app';

test('a tablet shows the list beside the agent', async ({ begin }) => {
  const a = await begin();
  await agent(a);
  await expect(row(a, 'fix login · claude')).toBeVisible();
  await expect(a.page.locator('.convo')).toBeVisible();
  await expect(a.page.locator('.message-input')).toBeVisible();
});
