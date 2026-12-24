// Journey 15: a browser that refuses IndexedDB shows the crash screen, not a blank page; it is readable in light and dark.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'

for (const colorScheme of ['light', 'dark'] as const) {
  for (const [locale, title] of [['en-GB', 'Your data cannot be opened'], ['de-DE', 'Deine Daten lassen sich nicht öffnen']] as const) {
    test.describe(`${colorScheme} ${locale}`, () => {
      test.use({ colorScheme, locale })

      test('blocked database', async ({ page }) => {
        await page.addInitScript(() => {
          IDBFactory.prototype.open = () => {
            throw new DOMException('blocked for the test', 'SecurityError')
          }
        })
        await page.goto('/')
        const alert = page.getByRole('alert')
        await expect(alert.getByRole('heading', { name: title })).toBeVisible()
        await expect(alert.getByRole('button')).toBeVisible()
        // axe reports a contrast near 1:1 as "needs review", not as a violation, so measure it.
        expect(await alert.evaluate((el) => {
          const lum = (css: string) => {
            const [r, g, b] = css.match(/\d+/g)!.slice(0, 3).map((v) => (Number(v) / 255 <= 0.04045 ? Number(v) / 255 / 12.92 : ((Number(v) / 255 + 0.055) / 1.055) ** 2.4))
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const { color, backgroundColor } = getComputedStyle(el)
          const [hi, lo] = [lum(color), lum(backgroundColor)].sort((a, b) => b - a)
          return (hi + 0.05) / (lo + 0.05)
        })).toBeGreaterThan(4.5)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
        expect(violations.map((v) => v.id)).toEqual([])
      })
    })
  }
}
