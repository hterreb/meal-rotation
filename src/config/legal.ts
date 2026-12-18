/**
 * Operator details for the Impressum and the privacy policy (controller).
 * The privacy policy needs only name and email.
 * TODO before a paid tier launches: the Impressum needs a postal address (street, postal code, city, country).
 * While the address is empty, the Impressum entry stays hidden in Settings.
 */
export const LEGAL = {
  name: 'Lutz Berreth',
  street: '',
  postalCode: '',
  city: '',
  country: '',
  email: 'lutz.berreth@gmail.com',
}

export type LegalField = keyof typeof LEGAL

export const REQUIRED_LEGAL_FIELDS: LegalField[] = ['name', 'street', 'postalCode', 'city', 'country', 'email']

export const missingLegalFields = (): LegalField[] => REQUIRED_LEGAL_FIELDS.filter((f) => LEGAL[f].trim() === '')

/** The Impressum is shown only when the full address is filled in. */
export const imprintReady = (): boolean => missingLegalFields().length === 0

/** Last update of both legal texts. */
export const LEGAL_UPDATED = { en: '18 December 2026', de: '18. Dezember 2026' }
