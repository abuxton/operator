import type { OperatorApi } from '../core/api'

declare global {
  interface Window { operator: OperatorApi }
}
