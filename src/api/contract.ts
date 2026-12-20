// API contract shared by the Worker (worker/) and the client (src/api/client.ts).
// All AI endpoints are POST and need the header `cf-turnstile-response`. Errors: `{ error: ApiErrorCode }`.
// Endpoints:
//   POST /api/import/url      { url, lang }                         -> { recipe }
//   POST /api/import/picture  multipart `images` (1-4), `lang`      -> { recipe, lowConfidence }
//   POST /api/tags            { title, ingredients, lang }          -> { tags }
//   POST /api/link            { lines: {id,text}[], lang }          -> { links }
//   POST /api/scan            multipart `images` (1-6), `lang`      -> { finds }
//   POST /api/bring           { title, lines, servings, lang }      -> { pageUrl, deeplink }  (no Turnstile)
//   GET  /bring/<payload>.<sig>  HTML page with schema.org Recipe JSON-LD; 410 when expired or tampered

import type { NutritionValues, RecipeTags } from '../db/types'

export type { RecipeTags }
export type Lang = 'en' | 'de'

export type ApiErrorCode =
  | 'turnstile_failed'
  | 'rate_limited'
  | 'ai_quota_exhausted'
  | 'ai_busy'
  | 'ai_failed'
  | 'fetch_failed'
  | 'no_recipe'
  | 'bad_request'
  | 'too_large'

export interface ErrorBody {
  error: ApiErrorCode
}

export interface ImportedRecipe {
  title: string
  image?: { base64: string; contentType: string }
  servings?: number
  /** Raw ingredient lines, unparsed. */
  ingredients: string[]
  steps: string[]
  /** Minutes. */
  totalTime?: number
  sourceUrl?: string
  tags: RecipeTags
  /** Per serving, as the recipe's page states it (nutrition spec §4, source 2). */
  nutrition?: NutritionValues
}

/** `imageOnly`: fetch the page and return just its photo; no AI call. */
export interface ImportUrlRequest { url: string; lang: Lang; imageOnly?: boolean }
export interface ImportUrlImageResponse { image?: ImportedRecipe['image'] }
export interface ImportUrlResponse { recipe: ImportedRecipe }

export interface ImportPictureResponse {
  recipe: ImportedRecipe
  lowConfidence: (keyof ImportedRecipe)[]
}

export interface TagsRequest { title: string; ingredients: string[]; lang: Lang }
export interface TagsResponse { tags: RecipeTags }

export interface LinkRequest { lines: { id: string; text: string }[]; lang: Lang }
export interface LinkResult { id: string; itemId: string | null; confidence: number }
export interface LinkResponse { links: LinkResult[] }

export interface ScanFind { itemId: string; confidence: number }
export interface ScanResponse { finds: ScanFind[] }

export interface BringRequest { title: string; lines: string[]; servings: number; lang: Lang }
export interface BringResponse { pageUrl: string; deeplink: string }

export const TURNSTILE_HEADER = 'cf-turnstile-response'
/** Action the widget sets; the Worker rejects tokens issued for any other action. */
export const TURNSTILE_ACTION = 'ai'
export const LIMITS = {
  importImages: 4,
  scanImages: 6,
  /** Per uploaded image, bytes. The client sends JPEG at quality 0.82-0.85 with a long edge of at most 1600 px: pure noise at that size is about 1.8 MB, a real photo under 1 MB. */
  imageBytes: 2.5 * 1024 * 1024,
  /** Whole multipart body, bytes. */
  uploadBytes: 12 * 1024 * 1024,
  bringLines: 200,
  linkLines: 100,
  /** Recipe image returned by URL import, bytes. */
  recipeImageBytes: 5 * 1024 * 1024,
  bringTtlMs: 60 * 60 * 1000,
} as const
