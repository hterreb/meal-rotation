// Sentry user feedback form, loaded on first use: the form code (about 20 kB gzip) stays out of the main bundle.
// No name field, no screenshot, no branding. Feedback events are scrubbed in init.ts (they skip beforeSend).
import * as Sentry from '@sentry/react'

// The form sits in a shadow root; CSS custom properties inherit into it, so the app's tokens apply in light and dark.
const theme = {
  foreground: 'var(--ink)',
  background: 'var(--paper)',
  accentForeground: 'var(--on-ink)',
  accentBackground: 'var(--ink)',
  successColor: 'var(--signal-green)',
  errorColor: 'var(--alert)',
}

type Integration = ReturnType<ReturnType<typeof import('@sentry/feedback').buildFeedbackIntegration>>
let integration: Promise<Integration> | undefined
let dialog: { removeFromDom(): void } | undefined

/** False when Sentry is off (no DSN in the build): then there is nowhere to send feedback. */
export const feedbackEnabled = (): boolean => Sentry.isEnabled()

/** Opens the form as a native modal dialog. `texts` are the form's labels in the UI language. */
export async function openFeedback(texts: Record<string, string>): Promise<void> {
  integration ??= import('@sentry/feedback').then(({ buildFeedbackIntegration, feedbackModalIntegration, feedbackScreenshotIntegration }) => {
    const i = buildFeedbackIntegration({ getModalIntegration: () => feedbackModalIntegration, getScreenshotIntegration: () => feedbackScreenshotIntegration })({
      autoInject: false, showName: false, enableScreenshot: false, showBranding: false, themeLight: theme, themeDark: theme,
    })
    Sentry.addIntegration(i)
    return i
  })
  closeFeedback()
  const form = await (await integration).createForm({ ...texts, onFormClose: closeFeedback, onFormSubmitted: closeFeedback })
  dialog = form
  form.appendToDom()
  form.open()
}

/** Removes the form, if open. Call when its opener unmounts. */
export function closeFeedback(): void {
  dialog?.removeFromDom()
  dialog = undefined
}
