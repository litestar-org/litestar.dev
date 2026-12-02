import { afterAll, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import type { RunnerIn, RunnerOut } from '~/workers/litestar-runner.worker'
import { useLitestarRunner } from '~/composables/useLitestarRunner'

/** Stands in for the Pyodide worker: records what it's sent, replies on demand. */
class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = []
  received: RunnerIn[] = []
  terminated = false

  constructor() {
    super()
    FakeWorker.instances.push(this)
  }

  postMessage(message: RunnerIn) {
    this.received.push(message)
  }

  terminate() {
    this.terminated = true
  }

  reply(message: RunnerOut) {
    this.dispatchEvent(new MessageEvent('message', { data: message }))
  }
}

vi.stubGlobal('Worker', FakeWorker)
afterAll(() => vi.unstubAllGlobals())

/** A chapter page: its own effect scope, torn down when the reader moves on. */
const openChapter = () => {
  const scope = effectScope()
  const runner = scope.run(() => useLitestarRunner())!
  return { runner, leave: () => scope.stop() }
}

describe('useLitestarRunner', () => {
  it('keeps one booted Python across chapters', async () => {
    const first = openChapter()
    first.runner.boot()

    expect(FakeWorker.instances).toHaveLength(1)
    const worker = FakeWorker.instances[0]!
    worker.reply({ type: 'ready' })
    expect(first.runner.status.value).toBe('ready')

    // Nuxt remounts the page between chapters, disposing the first scope.
    first.leave()
    const second = openChapter()
    second.runner.boot()

    expect(worker.terminated).toBe(false)
    expect(FakeWorker.instances).toHaveLength(1)
    expect(second.runner.status.value).toBe('ready')
    expect(worker.received.filter(({ type }) => type === 'init')).toHaveLength(
      1,
    )

    // Runs from the new chapter still reach it, and come back to that chapter.
    const run = second.runner.run({ 'main.py': '' }, [{ path: '/' }])
    const sent = worker.received.at(-1)
    expect(sent?.type).toBe('run')
    const id = (sent as Extract<RunnerIn, { type: 'run' }>).id
    worker.reply({
      type: 'result',
      id,
      payload: JSON.stringify({
        results: [
          { label: 'GET /', status: 200, contentType: 'text/plain', body: '' },
        ],
      }),
    })

    await run
    expect(second.runner.results.value).toHaveLength(1)
    second.leave()
  })
})
