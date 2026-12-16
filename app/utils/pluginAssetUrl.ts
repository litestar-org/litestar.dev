import { hasProtocol, joinURL } from 'ufo'

interface PluginRepoInfo {
  repo?: string
  stats?: { defaultBranch?: string }
}

/**
 * Rewrite a relative asset path from a synced plugin README to its raw GitHub
 * URL. Registry entries carry no `stats`, so the branch falls back to `HEAD`,
 * which raw.githubusercontent.com resolves to the repo's default branch.
 */
export function resolvePluginAssetUrl(
  url: string,
  plugin: PluginRepoInfo | null | undefined,
): string {
  if (!url || hasProtocol(url) || !plugin?.repo) return url
  return joinURL(
    'https://raw.githubusercontent.com/',
    plugin.repo.split('#')[0]!,
    plugin.stats?.defaultBranch || 'HEAD',
    url,
  )
}
