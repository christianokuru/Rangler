import { expect, test } from '@playwright/test'

test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'rg_consent', value: 'essential', url: process.env.E2E_BASE_URL ?? 'http://localhost:3100' }])
})

test('browse → product → add to bag → guest checkout → paid via webhook', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('question')
  await page.getByRole('link', { name: 'Find the ring' }).click()
  await expect(page).toHaveURL(/\/rings\/engagement-rings/)
  await page.locator('a.p').first().click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  // Size is required: the error is explained inline.
  await page.locator('.info').getByRole('button', { name: 'Add to bag' }).click()
  await expect(page.getByRole('alert')).toContainText('Choose a ring size')
  const size = page.locator('#size-select')
  const value = await size.locator('option:not([disabled])').first().getAttribute('value')
  await size.selectOption(value!)
  await page.locator('.info').getByRole('button', { name: 'Add to bag' }).click()
  await expect(page.getByRole('dialog', { name: 'Your bag' })).toBeVisible()
  await page.getByRole('link', { name: 'Checkout securely' }).click()

  await expect(page.getByRole('heading', { name: 'Where should it go?' })).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('e2e-buyer@example.com')
  await page.getByLabel('Full name').fill('Ọlá Adébáyọ̀')
  await page.getByLabel('Phone').fill('0803 123 4567')
  await page.getByText('Island', { exact: true }).click()
  await page.getByLabel('Street address').fill('3 Glover Road')
  await page.getByLabel('Area', { exact: true }).fill('Ikoyi')
  await page.getByRole('button', { name: /^Pay ₦/ }).click()

  await expect(page).toHaveURL(/\/pay\/demo\//)
  await page.getByRole('button', { name: /^Pay ₦.*\(test\)/ }).click()
  await expect(page).toHaveURL(/\/order\//)
  await expect(page.getByRole('heading', { name: /Thank you/ })).toBeVisible({ timeout: 20_000 })
  await expect(page).not.toHaveURL(/[?&]t=/)
})

test('declined payment keeps the bag and offers a retry', async ({ page }) => {
  await page.goto('/ring/the-ife')
  const size = page.locator('#size-select')
  await size.selectOption((await size.locator('option:not([disabled])').first().getAttribute('value'))!)
  await page.locator('.info').getByRole('button', { name: 'Add to bag' }).click()
  await page.getByRole('link', { name: 'Checkout securely' }).click()
  await page.getByLabel('Email', { exact: true }).fill('e2e-declined@example.com')
  await page.getByLabel('Full name').fill('Test Declined')
  await page.getByLabel('Phone').fill('08031234567')
  await page.getByText('Mainland', { exact: true }).click()
  await page.getByLabel('Street address').fill('1 Herbert Macaulay Way')
  await page.getByLabel('Area', { exact: true }).fill('Yaba')
  await page.getByRole('button', { name: /^Pay ₦/ }).click()
  await page.getByRole('button', { name: /Decline payment/ }).click()
  await expect(page.getByRole('heading', { name: /didn’t go through/ })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Try payment again' })).toBeVisible()
  await page.goto('/bag')
  await expect(page.locator('.line')).toHaveCount(1)
})

test('search tolerates a misspelling', async ({ page }) => {
  await page.goto('/search?q=adeze')
  await expect(page.locator('a.p').first()).toContainText('Adaeze')
})

test('legal pages are reachable from the footer and marked as drafts', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Privacy', 'Terms of sale', 'Cookies', 'Returns and resizing', 'Delivery in Lagos']) {
    await page.locator('footer').getByRole('link', { name, exact: true }).click()
    await expect(page.getByText(/Draft – needs review/i)).toBeVisible()
    await page.goBack()
  }
})

test('no horizontal scrolling on key pages', async ({ page }) => {
  for (const path of ['/', '/rings', '/ring/the-adaeze', '/bag', '/legal/privacy']) {
    await page.goto(path)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})
