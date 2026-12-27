import { describe, expect, it, vi } from 'vitest'
import { CATALOG, type CatalogItem } from '../src/domain/catalog'
import { candidateItems, MAX_CANDIDATES } from './candidates'
import { aiLink } from './ai'
import type { Env } from './env'

const ids = (text: string | string[]) => candidateItems((Array.isArray(text) ? text : [text]).map((t) => ({ text: t }))).map((c) => c.id)

describe('candidateItems', () => {
  it('finds the German-named item from a German line', () => {
    expect(ids('250 ml Hafermilch')).toContain('oat_milk')
    expect(ids('Räuchertofu')).toContain('tofu')
  })
  it('finds the item from an English line', () => {
    expect(ids('2 tbsp tahini paste')).toContain('tahini')
    expect(ids('1 can chickpeas')).toContain('chickpeas')
  })
  it('handles plural and umlaut forms', () => {
    expect(ids('Äpfel')).toContain('apple')
    expect(ids('3 Tomaten')).toContain('tomato')
    expect(ids('2 Aubergines')).toContain('eggplant')
  })
  it('finds a German compound by a contained word', () => {
    expect(ids('Rinderhack')).toContain('minced_beef')
  })
  it('contributes nothing for a line without a catalogue word', () => {
    expect(ids('qwxzv')).toEqual([])
    expect(ids('')).toEqual([])
  })
  it('is a union over lines without duplicates', () => {
    const out = ids(['Hafermilch', 'Hafermilch', 'tofu'])
    expect(out).toContain('oat_milk')
    expect(out).toContain('tofu')
    expect(new Set(out).size).toBe(out.length)
  })
  it('caps the list and keeps the best hits', () => {
    const many: CatalogItem[] = Array.from({ length: 200 }, (_, i) => ({ id: `x${i}`, name: { en: i === 150 ? 'zorbel berry' : 'zorbel', de: 'zz' }, synonyms: [], aisle: 'produce' }) as unknown as CatalogItem)
    const out = candidateItems([{ text: 'zorbel berry' }], 80, many)
    expect(out).toHaveLength(80)
    expect(out[0].id).toBe('x150')
    expect(candidateItems([{ text: 'Tomaten Zwiebeln Mehl Milch Butter Käse Eier Reis' }]).length).toBeLessThanOrEqual(MAX_CANDIDATES)
  })
})

describe('aiLink with candidates', () => {
  const env = (run: ReturnType<typeof vi.fn>) => ({ AI: { run } }) as unknown as Env
  it('skips the AI call when no line has a candidate', async () => {
    const run = vi.fn()
    const out = await aiLink(env(run), [{ id: 'a', text: 'qwxzv' }], 'en')
    expect(run).not.toHaveBeenCalled()
    expect(out).toEqual([{ id: 'a', itemId: null, confidence: 0 }])
  })
  it('lists only candidates in the prompt and rejects ids outside the list', async () => {
    const run = vi.fn().mockResolvedValue({ response: JSON.stringify({ links: [{ id: 'a', itemId: 'tofu', confidence: 0.9 }, { id: 'b', itemId: 'milk', confidence: 0.9 }] }) })
    const out = await aiLink(env(run), [{ id: 'a', text: 'Räuchertofu' }, { id: 'b', text: 'qwxzv' }], 'de')
    const system = run.mock.calls[0][1].messages[0].content as string
    expect(system).toContain('tofu: ')
    expect(system.length).toBeLessThan(CATALOG.length * 20)
    expect(out.find((l) => l.id === 'a')?.itemId).toBe('tofu')
    expect(out.find((l) => l.id === 'b')?.itemId).toBeNull()
  })
  it('never sends tap water to the model', async () => {
    const run = vi.fn().mockResolvedValue({ response: JSON.stringify({ links: [{ id: 'a', itemId: 'still_water', confidence: 0.9 }, { id: 'b', itemId: 'tofu', confidence: 0.9 }] }) })
    const out = await aiLink(env(run), [{ id: 'a', text: 'heißes Wasser' }, { id: 'b', text: 'Räuchertofu' }], 'de')
    expect(run.mock.calls[0][1].messages[1].content).not.toContain('Wasser')
    expect(out).toEqual([{ id: 'a', itemId: null, confidence: 0 }, { id: 'b', itemId: 'tofu', confidence: 0.9 }])
  })
})
