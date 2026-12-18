export { RecipesTab } from './RecipesTab'
import { consumeSharedUrl } from './share'

/** True when the app was opened through the Android share target with a link. */
export const hasSharedUrl = (): boolean => consumeSharedUrl() !== undefined
export { RecipeViewer } from './RecipeViewer'
