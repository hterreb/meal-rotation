import { describe, expect, it } from 'vitest'
import type { ErrorEvent } from '@sentry/react'
import { scrubBreadcrumb, scrubEvent, stripUrlTail } from './scrub'

describe('Sentry scrubber', () => {
  it('removes query strings and fragments from URLs', () => {
    expect(stripUrlTail('failed https://meal.chaser.page/?share&url=https%3A%2F%2Fcook.example%2Fpasta&text=Omas%20Lasagne#x'))
      .toBe('failed https://meal.chaser.page/')
  })

  it('strips personal data from an event', () => {
    const event = {
      type: undefined,
      user: { ip_address: '1.2.3.4' },
      extra: { recipe: 'Omas Lasagne' },
      request: { url: 'https://meal.chaser.page/?title=Omas%20Lasagne', headers: { cookie: 'a=b' }, data: 'Omas Lasagne', query_string: 'title=x' },
      exception: { values: [{ type: 'Error', value: 'boom at https://meal.chaser.page/?text=500g%20Mehl', stacktrace: { frames: [{ filename: 'https://meal.chaser.page/a.js?v=1', vars: { title: 'Omas Lasagne' } }] } }] },
      breadcrumbs: [
        { category: 'console', message: 'Omas Lasagne' },
        { category: 'ui.click', message: 'button.recipe > Omas Lasagne' },
        { category: 'fetch', data: { method: 'POST', url: '/api/tags?x=Mehl', status_code: 200, request_body: 'Mehl', response: 'Zucker' } },
      ],
    } as unknown as ErrorEvent
    const out = JSON.stringify(scrubEvent(event))
    expect(out).not.toMatch(/Lasagne|Mehl|Zucker|1\.2\.3\.4|cookie|\?v=1|title=/)
    expect(out).toContain('/api/tags')
    expect(out).toContain('"status_code":200')
  })

  it('drops console and click breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'Omas Lasagne' })).toBeNull()
    expect(scrubBreadcrumb({ category: 'ui.input', message: 'Mehl' })).toBeNull()
  })
})
