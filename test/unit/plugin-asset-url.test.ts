import { describe, it, expect } from 'vitest'
import { resolvePluginAssetUrl } from '../../app/utils/pluginAssetUrl'

// Plugin READMEs are synced from each plugin's GitHub repo, so relative image
// paths (e.g. sqlspec's `docs/assets/logos/...`) must be rewritten to raw
// GitHub URLs. Registry entries carry no `stats`, so the branch falls back to
// HEAD (the repo's default branch) instead of crashing the prerender.

describe('resolvePluginAssetUrl', () => {
  it('rewrites a relative path to raw GitHub on HEAD when stats are missing', () => {
    expect(
      resolvePluginAssetUrl('docs/assets/logo.svg', {
        repo: 'litestar-org/sqlspec',
      }),
    ).toBe(
      'https://raw.githubusercontent.com/litestar-org/sqlspec/HEAD/docs/assets/logo.svg',
    )
  })

  it('uses stats.defaultBranch when present and strips a #fragment from repo', () => {
    expect(
      resolvePluginAssetUrl('logo.svg', {
        repo: 'org/repo#subdir',
        stats: { defaultBranch: 'develop' },
      }),
    ).toBe('https://raw.githubusercontent.com/org/repo/develop/logo.svg')
  })

  it('leaves absolute URLs untouched', () => {
    const url = 'https://img.shields.io/badge/x.svg'
    expect(resolvePluginAssetUrl(url, { repo: 'org/repo' })).toBe(url)
  })

  it('leaves the path untouched when the plugin has no repo', () => {
    expect(resolvePluginAssetUrl('logo.svg', undefined)).toBe('logo.svg')
    expect(resolvePluginAssetUrl('logo.svg', {})).toBe('logo.svg')
  })
})
