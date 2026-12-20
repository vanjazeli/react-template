import type { HttpHandler } from 'msw'
import { setupWorker } from 'msw/browser'

export const WORKER = setupWorker(
  ...Object.values(import.meta.glob<{ handler: HttpHandler | Array<HttpHandler> }>('/src/**/*.handler.ts', { eager: true })).flatMap(mod =>
    Array.isArray(mod.handler) ? mod.handler : [mod.handler]
  )
)
