import { expect, test } from '@playwright/test';

for (const viewport of [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test(`${viewport.name} portfolio media and mocked contact`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    await page.route('https://**/*', (route) => route.abort());
    // Serve a tiny image locally so media loading is exercised without a CDN request.
    await page.route('https://**/thumbnails/*.jpg', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
          'base64'
        ),
      })
    );
    let submissions = 0;
    await page.route('http://localhost:4173/__mock_contact', async (route) => {
      submissions += 1;
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toMatchObject({
        name: 'Local Test',
        email: 'local@example.invalid',
        subject: 'Dependency smoke',
        message: 'Local mocked submission',
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/');
    await expect(page.getByText('CHRIS MCMILLON').first()).toBeVisible();

    const portfolio = page.locator('#portfolio');
    await portfolio.scrollIntoViewIfNeeded();
    const featured = portfolio.locator('video').first();
    await expect(featured).toHaveAttribute('src', /\/Reels\/Company\/BLNK_2020-Reel\.mp4$/);
    await expect(featured).toHaveAttribute('poster', /\/thumbnails\/01-blnk-reel-2020\.jpg$/);
    const thumbnail = portfolio.locator('img').first();
    await thumbnail.scrollIntoViewIfNeeded();
    await expect(thumbnail).toHaveJSProperty('complete', true);
    expect(
      await thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)
    ).toBeGreaterThan(0);
    await portfolio.getByText('FEATURED PROJECT').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').locator('video')).toHaveAttribute('controls', '');
    await page.getByRole('button', { name: 'Close video' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const contact = page.locator('#contact');
    await contact.scrollIntoViewIfNeeded();
    await contact.locator('#name').fill('Local Test');
    await contact.locator('#email').fill('local@example.invalid');
    await contact.locator('#subject').fill('Dependency smoke');
    await contact.locator('#message').fill('Local mocked submission');
    await contact.getByRole('button', { name: 'SEND MESSAGE' }).click();
    if (process.env.PLAYWRIGHT_MOCK_CONTACT === '1') {
      await expect(page.getByText('Message sent successfully!')).toBeVisible();
      expect(submissions).toBe(1);
      await expect(contact.locator('#name')).toHaveValue('');
    } else {
      await expect(page.getByText('Contact form is not configured yet')).toBeVisible();
      expect(submissions).toBe(0);
    }
  });
}
