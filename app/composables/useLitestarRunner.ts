import type {
  RunnerIn,
  RunnerOut,
  RunnerRequest,
} from '~/workers/litestar-runner.worker'

export interface RunnerResponse {
  label: string
  status: number
  contentType: string
  body: string
}

/** What the Python runner reports back for one execution. */
interface RunnerPayload {
  results?: RunnerResponse[]
  error?: string
}

export type RunnerStatus = 'idle' | 'booting' | 'ready' | 'failed'

// One worker for the whole visit, shared by every chapter. Nuxt remounts the
// chapter page on each navigation, so a worker owned by the page was terminated
// and Python booted from scratch on every chapter: the files came from the HTTP
// cache, but compiling the WASM and installing Litestar took seconds each time.
// Only the client ever writes these: the worker is created on the first `send`,
// which prerendering never reaches.
let worker: Worker | undefined
const status = ref<RunnerStatus>('idle')
const statusMessage = ref('')
const bootError = ref<string>()
const pending = new Map<number, (payload: RunnerPayload) => void>()
let nextId = 0

const ensureWorker = () => {
  if (worker) return worker

  status.value = 'booting'
  statusMessage.value = 'Starting Python…'

  worker = new Worker(
    new URL('~/workers/litestar-runner.worker.ts', import.meta.url),
    { type: 'module', name: 'litestar-runner' },
  )

  worker.addEventListener('message', (event: MessageEvent<RunnerOut>) => {
    const message = event.data

    switch (message.type) {
      case 'status':
        statusMessage.value = message.message
        break
      case 'ready':
        status.value = 'ready'
        statusMessage.value = ''
        break
      case 'result':
        pending.get(message.id)?.(JSON.parse(message.payload) as RunnerPayload)
        pending.delete(message.id)
        break
      case 'failed':
        // A boot failure stops everything until `retryBoot`; a run failure
        // only ends that run.
        if (message.id === undefined) {
          status.value = 'failed'
          bootError.value = message.message
        } else {
          pending.get(message.id)?.({ error: message.message })
          pending.delete(message.id)
        }
        statusMessage.value = ''
        break
    }
  })

  return worker
}

const send = (message: RunnerIn) => ensureWorker().postMessage(message)

// Without this, every hot reload of this module in dev leaves a booted worker
// behind.
import.meta.hot?.dispose(() => {
  worker?.terminate()
  worker = undefined
})

/**
 * Drives the Pyodide worker that executes tutorial code.
 *
 * The worker and its boot status are shared across chapters; the results and
 * errors of runs belong to the caller.
 *
 * Client-only: call it from a component that renders inside `<ClientOnly>`,
 * since the worker has no meaning during prerendering.
 */
export const useLitestarRunner = () => {
  const running = ref(false)
  const results = ref<RunnerResponse[]>([])
  const runError = ref<string>()

  /** The last run's error, or why Python failed to boot. */
  const error = computed<string | undefined>({
    get: () => runError.value ?? bootError.value,
    set: (value) => {
      runError.value = value
    },
  })

  /** Start downloading Python ahead of the first Run click. */
  const boot = () => {
    if (status.value === 'idle') send({ type: 'init' })
  }

  /** Try booting again after a failure — the reader's "Try again" button. */
  const retryBoot = () => {
    if (status.value !== 'failed') return

    status.value = 'booting'
    statusMessage.value = 'Starting Python…'
    bootError.value = undefined
    runError.value = undefined
    send({ type: 'init' })
  }

  const run = async (
    files: Record<string, string>,
    requests: RunnerRequest[],
  ) => {
    running.value = true
    runError.value = undefined

    const id = ++nextId
    const payload = await new Promise<RunnerPayload>((resolve) => {
      pending.set(id, resolve)
      try {
        // Serialize here: `files` and `requests` arrive as Vue reactive
        // proxies, and structured clone throws DataCloneError on a Proxy.
        send({ type: 'run', id, payload: JSON.stringify({ files, requests }) })
      } catch (cause) {
        // Never leave the button spinning on a message we failed to post.
        pending.delete(id)
        resolve({
          error: cause instanceof Error ? cause.message : String(cause),
        })
      }
    })

    results.value = payload.results ?? []
    runError.value = payload.error
    running.value = false

    return payload
  }

  return {
    status: readonly(status),
    statusMessage: readonly(statusMessage),
    running: readonly(running),
    results,
    error,
    boot,
    retryBoot,
    run,
  }
}
