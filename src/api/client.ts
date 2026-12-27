// Typed client for the Worker API (contract in contract.ts). No UI: errors are thrown as ApiError with a code the UI translates.
import type { Language } from '../i18n/core'
import type { RecipeTags } from '../db/types'
import {
  TURNSTILE_HEADER,
  type ApiErrorCode,
  type BringResponse,
  type ImportedRecipe,
  type ImportPictureResponse,
  type ImportUrlImageResponse,
  type ImportUrlResponse,
  type LinkResponse,
  type ScanResponse,
  type TagsResponse,
} from './contract'
import { getTurnstileToken } from './turnstile'

export type { ImportedRecipe }

/** `network`: the request got no answer. `server`: it got one we cannot use (5xx, unknown or unreadable). */
export type ApiErrorKind = ApiErrorCode | 'network' | 'server'
const KNOWN: readonly ApiErrorKind[] = [
  'turnstile_failed', 'rate_limited', 'ai_quota_exhausted', 'ai_busy', 'ai_failed', 'fetch_failed', 'no_recipe', 'bad_request', 'too_large',
]

export class ApiError extends Error {
  code: ApiErrorKind
  constructor(code: ApiErrorKind) {
    super(code)
    this.name = 'ApiError'
    this.code = code
  }
}

async function call<T>(path: string, body: BodyInit, opts: { json: boolean; turnstile: boolean; signal?: AbortSignal }): Promise<T> {
  const headers: Record<string, string> = {}
  if (opts.json) headers['content-type'] = 'application/json'
  if (opts.turnstile) {
    try {
      headers[TURNSTILE_HEADER] = await getTurnstileToken()
    } catch {
      throw new ApiError('turnstile_failed')
    }
  }
  let res: Response
  let text: string
  try {
    res = await fetch(path, { method: 'POST', headers, body, signal: opts.signal })
    text = await res.text() // a connection that drops in the middle of the answer is a network failure too
  } catch {
    throw new ApiError('network')
  }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    data = undefined
  }
  if (!res.ok) {
    const code = (data as { error?: string } | undefined)?.error
    if (res.status === 413) throw new ApiError('too_large')
    if (res.status === 429) throw new ApiError('rate_limited')
    throw new ApiError(KNOWN.includes(code as ApiErrorKind) ? (code as ApiErrorKind) : 'server')
  }
  if (typeof data !== 'object' || data === null) throw new ApiError('server')
  return data as T
}

const postJson = <T>(path: string, payload: unknown, signal?: AbortSignal) =>
  call<T>(path, JSON.stringify(payload), { json: true, turnstile: true, signal })

function form(files: File[], lang: Language): FormData {
  const fd = new FormData()
  for (const f of files) fd.append('images', f, f.name)
  fd.append('lang', lang)
  return fd
}

export async function importFromUrl(url: string, lang: Language, signal?: AbortSignal): Promise<ImportedRecipe> {
  return (await postJson<ImportUrlResponse>('/api/import/url', { url, lang }, signal)).recipe
}

/** Photo of a recipe page only. Costs no AI quota. */
export async function importPageImage(url: string, lang: Language): Promise<ImportedRecipe['image']> {
  return (await postJson<ImportUrlImageResponse>('/api/import/url', { url, lang, imageOnly: true })).image
}

export async function importFromPictures(
  files: File[],
  lang: Language,
  signal?: AbortSignal,
): Promise<{ recipe: ImportedRecipe; lowConfidence: (keyof ImportedRecipe)[] }> {
  return call<ImportPictureResponse>('/api/import/picture', form(files, lang), { json: false, turnstile: true, signal })
}

export async function fetchTags(input: { title: string; ingredients: string[] }, lang: Language): Promise<RecipeTags> {
  return (await postJson<TagsResponse>('/api/tags', { ...input, lang })).tags
}

export async function linkIngredients(
  lines: { id: string; text: string }[],
  lang: Language,
): Promise<{ id: string; itemId: string | null; confidence: number }[]> {
  return (await postJson<LinkResponse>('/api/link', { lines, lang })).links
}

export async function scanPantry(files: File[], lang: Language): Promise<{ itemId: string; confidence: number }[]> {
  return (await call<ScanResponse>('/api/scan', form(files, lang), { json: false, turnstile: true })).finds
}

export async function sendToBring(
  input: { title: string; lines: string[]; servings: number },
  lang: Language,
): Promise<{ pageUrl: string; deeplink: string }> {
  return postJson<BringResponse>('/api/bring', { ...input, lang })
}
