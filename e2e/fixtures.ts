import { expect, test as base } from '@playwright/test';

/**
 * Pages stream in: for a moment after `load`, a hidden copy of the content can sit beside the visible one, so a
 * locator finds two of everything. Visitors never see it. `page.goto` here also waits for that to finish.
 */
export const test = base.extend({
  page: async ({ page }, runTest) => {
    const goto = page.goto.bind(page);
    page.goto = async (...args) => {
      const response = await goto(...args);
      await expect(page.locator('template[id^="B:"], div[hidden][id^="S:"]')).toHaveCount(0);
      return response;
    };
    await runTest(page);
  },
});

export { expect };
