import { test, expect } from './fixtures';

const PUBLIC_ROUTES = [
  '/',
  '/stays',
  '/lagos',
  '/about',
  '/how-it-works',
  '/safety',
  '/faqs',
  '/legal',
  '/signin',
  '/partners/apply',
];

const REQUIRED_VIEWPORT_WIDTHS = [320, 375, 390, 430, 768, 1440] as const;

test.describe('HAMLET Next.js App Router — Guest Property Discovery & Automatic Currency', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route} with zero horizontal overflow and clear landmarks`, async ({
      page,
    }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('main')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });
  }

  test('maintains zero horizontal overflow across 320px, 375px, 390px, 430px, 768px, and 1440px on / and /stays', async ({
    page,
  }) => {
    for (const width of REQUIRED_VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });

      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1, name: /Find your\s*place to\s*belong/i })).toBeVisible();
      const homeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(homeOverflow, `/ should not overflow horizontally at ${width}px`).toBe(false);

      await page.goto('/stays');
      await expect(
        page.getByRole('heading', { level: 1, name: /Find a shortlet/i }),
      ).toBeVisible();
      const staysOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(staysOverflow, `/stays should not overflow horizontally at ${width}px`).toBe(
        false,
      );
    }
  });

  test('applies compiled Tailwind CSS responsive breakpoints and HAMLET theme styles', async ({
    page,
  }) => {
    await page.goto('/');
    const viewport = page.viewportSize();
    const mobileMenuBtn = page.getByRole('button', { name: /Open navigation menu/i });
    const desktopNav = page.getByRole('navigation', { name: 'Primary navigation' });

    if (viewport && viewport.width >= 1024) {
      await expect(desktopNav).toBeVisible();
      await expect(mobileMenuBtn).toBeHidden();
    } else {
      await expect(mobileMenuBtn).toBeVisible();
      await expect(desktopNav).toBeHidden();
    }

    const heroBg = await page
      .locator('main section')
      .first()
      .evaluate(el => getComputedStyle(el).backgroundColor);
    expect(heroBg).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('removes manual currency switcher controls and auto-detects NGN, GBP, and USD cleanly', async ({
    browser,
  }) => {
    // /stays no longer shows a "₦ (NGN)" label and this suite runs without
    // listings, so read the detected currency from Horatio's pricing answer,
    // which is built from the same currency context that formats stay prices.
    const expectDetectedCurrency = async (
      contextOptions: Parameters<typeof browser.newContext>[0],
      currency: 'NGN' | 'GBP' | 'USD',
      withRates = true,
    ) => {
      const ctx = await browser.newContext(contextOptions);
      // This suite has no database, so the real country answer is given rates here.
      if (withRates) {
        await ctx.route('**/api/geo', async route => {
          const response = await route.fetch();
          const rates = [['USD', 1398], ['GBP', 1746]].map(([unit, ngnPerUnit]) => ({
            currency: unit, currencyPair: `NGN/${unit}`, ngnPerUnit, source: 'test', isActive: true,
          }));
          await route.fulfill({ json: { ...(await response.json()), rates } });
        });
      }
      const page = await ctx.newPage();
      await page.goto('/stays');
      await expect(page.locator('button[aria-label*="Display prices in"]')).toHaveCount(0);

      const headerPill = page.getByRole('button', { name: /Ask Horatio — HAMLET assistant/i }).first();
      if (await headerPill.isVisible()) {
        // A tap made before the page's scripts are ready is lost, so tap until the panel opens.
        const question = page.getByLabel('Ask Horatio a question');
        await expect(async () => {
          if (!(await question.isVisible())) await headerPill.click({ timeout: 1_000 });
          await expect(question).toBeVisible({ timeout: 1_500 });
        }).toPass({ timeout: 12_000 });
      } else {
        await page.getByRole('button', { name: /Open navigation menu/i }).click();
        await page
          .getByRole('navigation', { name: 'Mobile navigation' })
          .getByRole('button', { name: /Ask Horatio/i })
          .click();
      }
      await page.getByLabel('Ask Horatio a question').fill('What currency are prices shown in?');
      await page.getByRole('button', { name: 'Send question' }).click();
      await expect(page.getByText(`Prices display in ${currency}.`).last()).toBeVisible();
      await ctx.close();
    };

    // 1. Default Lagos visitor -> NGN with zero manual currency toggle buttons
    await expectDetectedCurrency({ locale: 'en-NG', timezoneId: 'Africa/Lagos' }, 'NGN');

    // 2. UK visitor -> GBP automatically via locale/timezone and /api/geo
    await expectDetectedCurrency(
      { locale: 'en-GB', timezoneId: 'Europe/London', extraHTTPHeaders: { 'x-vercel-ip-country': 'GB' } },
      'GBP',
    );

    // 3. US visitor -> USD automatically via locale/timezone and /api/geo
    await expectDetectedCurrency(
      { locale: 'en-US', timezoneId: 'America/New_York', extraHTTPHeaders: { 'x-vercel-ip-country': 'US' } },
      'USD',
    );

    // 4. No real exchange rate -> naira, never a made-up dollar price
    await expectDetectedCurrency(
      { locale: 'en-US', timezoneId: 'America/New_York', extraHTTPHeaders: { 'x-vercel-ip-country': 'US' } },
      'NGN',
      false,
    );
  });

  test('supports homepage neighbourhood discovery, combined /stays filters, price validation, and Clear filters', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Find your\s*place to\s*belong/i })).toBeVisible();
    // The Lagos area tiles sit under the search, and the stays follow without an extra title.
    await expect(
      page.getByRole('region', { name: 'Browse shortlets by Lagos area' }).getByRole('link', { name: /All Lagos/i }),
    ).toBeVisible();

    const neighbourhoods = page.getByRole('region', { name: 'Lagos neighbourhoods' });
    await expect(neighbourhoods.getByRole('link', { name: /Island energy/i })).toBeVisible();
    await expect(neighbourhoods.getByRole('link', { name: /Mainland rhythm/i })).toBeVisible();

    // Mood cards filter by the corridor in their caption (Yaba · Ikeja · Surulere).
    await neighbourhoods.getByRole('link', { name: /Mainland rhythm/i }).click();
    await expect(page).toHaveURL(/\/stays\?area=Lagos\+Mainland/);
    await expect(page.getByRole('button', { name: /Clear filters/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Clear filters/i }).first().click();
    await expect(page).not.toHaveURL(/area=/);

    // Navigate to /stays with combined filters & verify invalid min > max price validation
    await page.goto('/stays?area=Yaba&minPrice=300000&maxPrice=100000');
    await expect(
      page.getByText(/Minimum price cannot be higher than maximum price/i).first(),
    ).toBeVisible();

    await page.getByRole('button', { name: /Clear filters/i }).first().click();
    await expect(page).toHaveURL(/\/stays$/);
  });

  test('omits illustrative showcase demo concepts across / and /stays and returns 404 for removed showcase routes', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText(/Illustrative concept/i)).toHaveCount(0);
    await expect(page.getByText(/Lagos showcase concepts/i)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /View showcase/i })).toHaveCount(0);

    await page.goto('/stays');
    await expect(
      page.getByRole('heading', { level: 1, name: /Find a shortlet/i }),
    ).toBeVisible();
    await expect(page.getByText(/Illustrative concept/i)).toHaveCount(0);
    await expect(page.getByText(/Lagos showcase concepts/i)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /View showcase/i })).toHaveCount(0);

    const removedDemoRes = await page.goto('/stays/showcase/hamlet-preview-lagos-001');
    expect(removedDemoRes?.status()).toBe(404);
    await expect(page.getByText(/Page not found\./i)).toBeVisible();
  });

  test('uses streamlined email-and-password guest sign-up and preserves ?next= intent', async ({
    page,
  }) => {
    await page.goto(
      '/signin?mode=signup&next=%2Fstays%2Fsample-id%3FcheckIn%3D2026-12-01%26checkOut%3D2026-12-04%26guests%3D2%26step%3D2',
    );
    await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel(/Email address/i)).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create my account/i })).toBeVisible();
    await expect(page.getByLabel(/Full name/i)).toHaveCount(0);
    await expect(page.getByLabel(/Phone/i)).toHaveCount(0);
    await expect(page.getByLabel(/Referral code/i)).toHaveCount(0);
  });

  test('captures referral code from a referral link and shows it locked, not as a manual signup field', async ({
    page,
  }) => {
    await page.goto('/?ref=HML-LOCK123');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('hamlet:referral-code')))
      .toBe('HML-LOCK123');
    await page.goto('/signin?mode=signup');
    await expect(page.getByLabel(/Email address/i)).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create my account/i })).toBeVisible();
    const referralField = page.getByLabel(/Referral code/i);
    await expect(referralField).toHaveValue('HML-LOCK123');
    await expect(referralField).not.toBeEditable();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('hamlet:referral-code')))
      .toBe('HML-LOCK123');
  });

  test('redirects legacy #/ hash deep links cleanly to Next.js App Router paths during cutover', async ({
    page,
  }) => {
    await page.goto('/#/partner/register?ref=HML-CUTOVER1');
    await page.waitForURL('**/partners/apply?ref=HML-CUTOVER1');
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('renders mobile hero search, full-screen nav drawer, and accordion footer at 390x844', async ({
    browser,
  }) => {
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'en-NG',
      timezoneId: 'Africa/Lagos',
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto('/');

    // Mobile hero and homepage search form
    await expect(
      mobilePage.getByRole('heading', { level: 1, name: /Find your\s*place to\s*belong/i }),
    ).toBeVisible();
    const mobileSearchRegion = mobilePage.getByRole('region', { name: 'Search for a shortlet' });
    await expect(mobileSearchRegion).toBeVisible();
    await expect(mobileSearchRegion.getByRole('heading', { name: 'Where to?' })).toBeVisible();
    // On phones the search is one small pill that pops up the form in a sheet.
    await mobileSearchRegion.getByRole('button', { name: /Search Lagos shortlets/i }).click();
    const mobileSearchSheet = mobilePage.getByRole('dialog', { name: 'Find a shortlet' });
    await expect(mobileSearchSheet).toBeVisible();
    const mobileSearchForm = mobileSearchSheet.getByRole('search', {
      name: /Search Lagos shortlets/i,
    });
    await expect(mobileSearchForm).toBeVisible();
    await expect(mobileSearchForm.getByLabel('Enter a Lagos area')).toBeVisible();
    await expect(mobileSearchForm.getByRole('button', { name: /Find my shortlet/i })).toBeVisible();
    await mobilePage.keyboard.press('Escape');
    await expect(mobileSearchSheet).toBeHidden();

    // Homepage trust section
    await expect(
      mobilePage.getByRole('heading', { name: /Good stays\.\s*Zero guesswork\./i }),
    ).toBeVisible();

    // Mobile full-screen navigation drawer
    await mobilePage.getByRole('button', { name: /Open navigation menu/i }).click();
    const mobileDrawer = mobilePage.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobileDrawer).toBeVisible();
    await expect(mobileDrawer.getByRole('button', { name: /Ask Horatio/i })).toBeVisible();
    await expect(mobileDrawer.getByRole('link', { name: 'Explore shortlets' })).toBeVisible();
    await expect(mobileDrawer.getByRole('link', { name: 'Lagos guide' })).toBeVisible();
    await expect(mobileDrawer.getByRole('link', { name: 'Partner with us' })).toBeVisible();
    await expect(mobileDrawer.getByRole('link', { name: 'Create guest account' })).toBeVisible();
    await mobileDrawer.getByRole('button', { name: /Close navigation menu/i }).click();
    await expect(mobileDrawer).toBeHidden();

    // Mobile collapsible accordion footer
    const exploreToggle = mobilePage.locator('footer').getByRole('button', {
      name: /Explore Lagos/i,
    });
    await expect(exploreToggle).toHaveAttribute('aria-expanded', 'false');
    await exploreToggle.click();
    await expect(exploreToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(
      mobilePage.locator('#footer-accordion-explore').getByRole('link', {
        name: /All Lagos shortlets/i,
      }),
    ).toBeVisible();

    // Homepage search submits the chosen area to /stays
    await mobileSearchRegion.getByRole('button', { name: /Search Lagos shortlets/i }).click();
    const searchSheet = mobilePage.getByRole('dialog', { name: 'Find a shortlet' });
    await searchSheet.getByLabel('Enter a Lagos area').fill('Yaba');
    await searchSheet.getByRole('button', { name: /Find my shortlet/i }).click();
    await expect(mobilePage).toHaveURL(/\/stays\?area=Yaba/);

    await mobileCtx.close();
  });

  test('serves crawler endpoints, /api/geo, structured data, and blocks unauthenticated API mutations', async ({
    request,
    page,
  }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain('Sitemap: https://hamlet.rest/sitemap.xml');

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain('https://hamlet.rest/stays');

    await page.goto('/about');
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toBe('https://hamlet.rest/about');

    const jsonLdScripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(jsonLdScripts.length).toBeGreaterThanOrEqual(2);
    const parsedNodes = jsonLdScripts.flatMap(raw => {
      const parsed = JSON.parse(raw) as { '@graph'?: Array<Record<string, unknown>>; '@type'?: string };
      return Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
    });
    const orgNodes = parsedNodes.filter(node => node['@type'] === 'Organization');
    const siteNodes = parsedNodes.filter(node => node['@type'] === 'WebSite');
    expect(orgNodes).toHaveLength(1);
    expect(siteNodes).toHaveLength(1);
    expect(orgNodes[0]?.name).toBe('HAMLET');
    expect(orgNodes[0]?.url).toBe('https://hamlet.rest');
    expect((orgNodes[0]?.parentOrganization as { name?: string })?.name).toBe(
      'Abundance Abodes',
    );
    expect(parsedNodes.some(node => node['@type'] === 'AboutPage')).toBe(true);
    expect(parsedNodes.some(node => node['@type'] === 'BreadcrumbList')).toBe(true);

    const geoGb = await request.get('/api/geo', {
      headers: { 'x-vercel-ip-country': 'GB' },
    });
    expect(geoGb.status()).toBe(200);
    expect(await geoGb.json()).toEqual({ country: 'GB', currency: 'GBP', rates: [] });

    const unauthBooking = await request.post('/api/booking-requests', {
      data: { propertyId: 'x', checkIn: '2026-12-01', checkOut: '2026-12-03', guests: 2 },
    });
    expect([401, 503]).toContain(unauthBooking.status());
  });

  test('renders PR #76 /admin/communications cleanly and keeps the owner-agent deal board hidden', async ({
    page,
  }) => {
    const commRes = await page.goto('/admin/communications');
    expect(commRes?.status()).toBe(200);
    await expect(page.getByRole('main')).toBeVisible();
    const commOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(commOverflow).toBe(false);

    // The deal board is hidden until it is approved: its address opens the partner overview (or sign-in from there).
    const hiddenDeals = await page.request.get('/partners/deals', { maxRedirects: 0 });
    expect(hiddenDeals.status()).toBe(307);
    expect(hiddenDeals.headers().location).toBe('/partners');
    await page.goto('/partners/deals');
    await expect(page).not.toHaveURL(/\/partners\/deals$/);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('link', { name: /Owner-agent deals/i })).toHaveCount(0);
  });
});


test('completes the destination, date and guest search journey on mobile and desktop', async ({ browser }) => {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      locale: 'en-NG',
      timezoneId: 'Africa/Lagos',
    });
    const page = await context.newPage();
    await page.goto('/');

    if (width < 761) {
      const region = page.getByRole('region', { name: 'Search for a shortlet' });
      await region.getByRole('button', { name: /Search Lagos shortlets/i }).click();
      await expect(page.getByRole('dialog', { name: 'Find a shortlet' })).toBeVisible();
    }

    const form = page.getByRole('search', { name: /Search Lagos shortlets/i });
    await expect(form).toBeVisible();
    const area = form.getByLabel('Enter a Lagos area');
    await area.fill('Yaba');
    await form.getByRole('option', { name: /Yaba/i }).click();

    // One date-range control: pick check-in, then check-out. The calendar opens in a dialog on the page.
    const todayDay = await page.evaluate(() => new Date().getDate());
    const checkInDay = 20;
    await form.locator('.hamlet-date-range__trigger').click();
    const calendar = page.getByRole('dialog', { name: 'Choose check-in and check-out dates' });
    await expect(calendar).toBeVisible();
    await expect(calendar.getByText('Choose your check-in date')).toBeVisible();
    // After the 20th the 20th is in the past, so use next month (check-in and check-out stay in it).
    if (todayDay >= checkInDay) await calendar.getByRole('button', { name: 'Next month' }).click();
    await calendar.getByRole('button', { name: new RegExp(`^${checkInDay} `) }).click();
    await expect(calendar.getByText('Now choose your check-out date')).toBeVisible();
    await calendar.getByRole('button', { name: /^22 / }).click();
    // Choosing the check-out date closes the calendar and shows both dates on the control.
    await expect(calendar).toBeHidden();
    await expect(form.locator('.hamlet-date-range__trigger')).toContainText(/20 .* 2026|20 .* 2027/);
    await expect(form.locator('.hamlet-date-range__trigger')).toContainText(/22 .* 20\d\d/);

    await form.locator('.cloth-select__trigger').click();
    await form.getByRole('option', { name: '3 guests' }).click();
    await form.getByRole('button', { name: /Find my shortlet/i }).click();

    await expect(page).toHaveURL(/\/stays\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get('area')).toBe('Yaba');
    expect(url.searchParams.get('checkIn')).toBeTruthy();
    expect(url.searchParams.get('checkOut')).toBeTruthy();
    expect(url.searchParams.get('guests')).toBe('3');
    await context.close();
  }
});

test('stay dates can be picked with the keyboard alone, and Escape closes only the calendar', async ({ page }) => {
  await page.goto('/');
  const phone = (page.viewportSize()?.width ?? 1440) < 761;
  if (phone) {
    const sheet = page.getByRole('dialog', { name: 'Find a shortlet' });
    await expect(async () => {
      if (!(await sheet.isVisible())) await page.getByRole('region', { name: 'Search for a shortlet' }).getByRole('button', { name: /Search Lagos shortlets/i }).click({ timeout: 1_000 });
      await expect(sheet).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 12_000 });
  }
  const form = page.getByRole('search', { name: /Search Lagos shortlets/i });
  const trigger = form.locator('.hamlet-date-range__trigger');
  const calendar = page.getByRole('dialog', { name: 'Choose check-in and check-out dates' });
  const focusedDay = calendar.locator('[data-day]:focus');
  await expect(async () => {
    if (!(await calendar.isVisible())) await trigger.press('Enter', { timeout: 1_000 });
    await expect(calendar).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 12_000 });

  // Focus starts on the first open day, arrows move it, and Tab stays inside.
  const first = await focusedDay.getAttribute('data-day');
  await page.keyboard.press('ArrowDown');
  const week = await focusedDay.getAttribute('data-day');
  expect((Date.parse(week!) - Date.parse(first!)) / 86_400_000).toBe(7);
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    await expect(calendar.locator(':focus')).toHaveCount(1);
  }

  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(trigger).toBeFocused();
  if (phone) await expect(page.getByRole('dialog', { name: 'Find a shortlet' })).toBeVisible();

  // Check-in, then check-out three nights later, then focus is back on the control.
  await page.keyboard.press('Enter');
  await expect(focusedDay).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(calendar.getByText('Now choose your check-out date')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(calendar).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).not.toContainText('Add date');
});

test.describe('HAMLET interface repairs', () => {
  test('the partner header keeps its menu button on screen on phones', async ({ page }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/partners/apply');
      // The loading header is replaced by the page's own while it streams in, so measure again if caught between the two.
      await expect(async () => {
        const menu = await page.getByRole('button', { name: /Open navigation menu/i }).boundingBox();
        expect(menu, `menu button at ${width}px`).not.toBeNull();
        expect(menu!.x + menu!.width).toBeLessThanOrEqual(width);
      }).toPass({ timeout: 5000 });
    }
  });

  test('the phone search sheet opens with dates, guests and the search button uncovered', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('.hp-pill-open').click();
    const sheet = page.getByRole('dialog', { name: 'Find a shortlet' });
    await expect(sheet.getByRole('button', { name: /Find my shortlet/i })).toBeVisible();
    await expect(sheet.locator('.psearch__panel')).toHaveCount(0);
    await sheet.getByPlaceholder('Search Lagos areas').click();
    await expect(sheet.locator('.psearch__panel')).toBeVisible();
  });

  test('voice search sits inside the search on every screen', async ({ page }) => {
    for (const [width, bar] of [[1440, '.hp-search-form-inline'], [390, '.hp-pill']] as const) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ['/', '/stays']) {
        await page.goto(route);
        const search = page.locator(bar);
        await expect(search).toBeVisible();
        const box = (await search.boundingBox())!;
        const mic = (await search.getByRole('button', { name: 'Search by voice' }).boundingBox())!;
        expect(mic.height, `${route} ${width}`).toBeGreaterThanOrEqual(44);
        expect(mic.x, `${route} ${width}`).toBeGreaterThan(box.x);
        expect(mic.x + mic.width, `${route} ${width}`).toBeLessThanOrEqual(box.x + box.width);
        expect(Math.abs(mic.y + mic.height / 2 - (box.y + box.height / 2)), `${route} ${width}`).toBeLessThan(4);
      }
    }
  });

  test('voice search covers the whole screen and changes the results on the stays page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/stays');
    await page.getByRole('button', { name: 'Search by voice' }).click();
    const layer = (await page.locator('.vs-backdrop').boundingBox())!;
    expect(layer).toMatchObject({ x: 0, y: 0, width: 1440, height: 900 });
    await page.getByLabel(/type (it|what you need)/i).fill('shortlet in Ikoyi');
    await page.getByRole('button', { name: 'Search stays' }).click();
    await expect(page).toHaveURL(/area=Ikoyi/);
    await expect(page.locator('.hp-search-form-inline').getByLabel('Enter a Lagos area')).toHaveValue('Ikoyi');
    await expect(page.getByRole('heading', { name: 'Stays in Ikoyi' })).toBeVisible();
  });

  test('the stays page reaches its results on the first screen, and the phone filters use the main date picker', async ({ page }) => {
    for (const [width, height, limit] of [[390, 844, 0.42], [1440, 900, 0.46]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/stays');
      await expect(page.locator('#discovery-results-heading')).toBeVisible();
      const results = (await page.locator('#discovery-results-heading').boundingBox())!;
      expect(results.y + results.height, `results heading at ${width}px`).toBeLessThan(height * limit);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/stays');
    await page.getByRole('button', { name: /^Filters/ }).click();
    const drawer = page.getByRole('dialog', { name: 'Filter Lagos shortlets' });
    await expect(drawer.locator('.hamlet-date-range__trigger')).toBeVisible();
    await expect(drawer.locator('input[type="date"]')).toHaveCount(0);
    await drawer.getByRole('button', { name: 'Show stays' }).click();
    await expect(drawer).toBeHidden();
  });

  test('Horatio keeps keyboard focus inside and gives it back on close', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/faqs');
    const opener = page.getByRole('main').getByRole('button', { name: 'Ask Horatio' });
    await opener.click();
    const panel = page.getByRole('dialog', { name: /Horatio/ });
    expect(await panel.evaluate(node => node.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      expect(await panel.evaluate(node => node.contains(document.activeElement))).toBe(true);
    }
    await panel.getByRole('button', { name: 'When do I pay for a booking?' }).click();
    await expect(panel.getByText(/you have 2 hours to pay/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('Horatio hands a message to the team, keeps it when sending fails, and never sends it twice', async ({ page }) => {
    const bodies: Array<Record<string, unknown>> = [];
    await page.route('**/api/team-messages', async route => {
      bodies.push(route.request().postDataJSON());
      if (bodies.length === 1) return route.fulfill({ status: 503, json: { error: 'We could not take your message just now.' } });
      return route.fulfill({ status: 201, json: { status: 'received', reference: 'HML-MSG-TEST000001' } });
    });
    await page.goto('/faqs');
    await page.getByRole('main').getByRole('button', { name: 'Ask Horatio' }).click();
    const panel = page.getByRole('dialog', { name: /Horatio/ });
    await panel.getByLabel('Ask Horatio a question').fill('Can I bring my small dog along?');
    await panel.getByRole('button', { name: 'Send question' }).click();
    await panel.getByRole('button', { name: /Send this to the team/ }).click();
    await expect(panel.getByLabel('Your message')).toHaveValue('Can I bring my small dog along?');
    await panel.getByLabel('Your name').fill('Test Guest');
    await panel.getByLabel('Email or WhatsApp number').fill('guest@example.com');
    await panel.getByRole('button', { name: 'Send to the team' }).click();
    await expect(panel.getByRole('alert')).toContainText('could not take your message');
    await expect(panel.getByRole('link', { name: 'Send it on WhatsApp' })).toHaveAttribute('href', /wa\.me/);
    await expect(panel.getByLabel('Your message')).toHaveValue('Can I bring my small dog along?');
    await panel.getByRole('button', { name: 'Send to the team' }).click();
    await expect(panel.getByRole('heading', { name: 'The team has your message' })).toBeFocused();
    await expect(panel.getByText('HML-MSG-TEST000001')).toBeVisible();
    expect(bodies).toHaveLength(2);
    expect(bodies[1].requestKey).toBeTruthy();
    expect(bodies[1].requestKey).toBe(bodies[0].requestKey);
  });

  test('on a phone Horatio floats, takes a voice note and answers with a search', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // A stand-in microphone and transcript, so nothing is recorded or sent.
    await page.addInitScript(() => {
      class FakeRecorder {
        state = 'inactive';
        mimeType = 'audio/webm';
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() { this.state = 'recording'; }
        stop() {
          this.state = 'inactive';
          this.ondataavailable?.({ data: new Blob(['x'.repeat(1000)]) });
          this.onstop?.();
        }
      }
      Object.defineProperty(window, 'MediaRecorder', { value: FakeRecorder });
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => new MediaStream() } });
    });
    let sent = 0;
    await page.route('**/api/public/voice-search/transcribe', route => {
      sent += 1;
      return route.fulfill({ json: { text: sent === 1 ? '.' : 'Two bedroom in Lekki under 200k' } });
    });
    await page.goto('/how-it-works');
    const float = page.locator('.ho-fab');
    // While the page streams in, its hidden copy holds a second button. One is left when it settles.
    await expect(float).toHaveCount(1);
    await expect(float).toHaveAccessibleName('Ask Horatio');
    // A hidden copy of the support band, as a streaming page has for a moment, must not send him away.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('afterbegin', '<div hidden id="hidden-copy"><section id="support"></section></div>');
    });
    for (let i = 0; i < 5; i += 1) {
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.waitForTimeout(100);
      await expect(float).not.toHaveAttribute('data-away', 'true', { timeout: 1 });
    }
    await page.evaluate(() => document.getElementById('hidden-copy')?.remove());
    const panel = page.getByRole('dialog', { name: /Horatio/ });
    // A tap made before the page's scripts are ready is lost, so tap until the panel opens.
    await expect(async () => {
      if (!(await panel.isVisible())) await float.click({ timeout: 1_000 });
      await expect(panel).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 12_000 });

    await panel.getByRole('button', { name: 'Record a voice note' }).click();
    await panel.getByRole('button', { name: 'Delete voice note' }).click();
    await expect(panel.getByLabel('Ask Horatio a question')).toBeVisible();
    expect(sent).toBe(0);

    // Noise comes back as a lone full stop: he says so, and asks nothing.
    await panel.getByRole('button', { name: 'Record a voice note' }).click();
    await panel.getByRole('button', { name: 'Send voice note' }).click();
    await expect(panel.getByRole('alert')).toHaveText('We did not catch anything. Try again.');
    await expect(panel.locator('.ho-you')).toHaveCount(0);

    await panel.getByRole('button', { name: 'Record a voice note' }).click();
    await panel.getByRole('button', { name: 'Send voice note' }).click();
    await expect(panel.getByText('Two bedroom in Lekki under 200k')).toBeVisible();
    await expect(panel.getByRole('link', { name: 'See matching stays' })).toHaveAttribute('href', '/stays?area=Lekki+Phase+1&bedrooms=2&maxPrice=200000');
    expect(sent).toBe(2);

    await page.keyboard.press('Escape');
    await expect(float).toBeFocused();
    // Gone from the support band down, even when the visitor jumps straight past it to the footer, and back at the top.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(float).toBeHidden();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(float).toBeVisible();
  });
});
