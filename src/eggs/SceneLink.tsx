import { ExternalLink } from '../shell/ExternalLink'

const SCENE = `https://www.youtube.com/results?${new URLSearchParams({ search_query: 'the matrix guns lots of guns scene' })}`

/** The scene that the kit winks at. Operator has nothing of it, only a search in the browser, and only after a click. */
export const SceneLink = () => <ExternalLink href={SCENE}>Find the scene on YouTube</ExternalLink>
