<script setup lang="ts">
import { resolvePluginAssetUrl } from '~/utils/pluginAssetUrl'

const route = useRoute()
const { data: plugin } = useNuxtData(`plugin-${route.params?.slug}`)

interface Source {
  srcset: string
  media?: string
  type?: string
  sizes?: string
  theme?: 'light' | 'dark'
}

const props = defineProps({
  src: {
    type: String,
    default: '',
  },
  alt: {
    type: String,
    default: '',
  },
  width: {
    type: [String, Number],
    default: undefined,
  },
  height: {
    type: [String, Number],
    default: undefined,
  },
  sources: {
    type: [Array, String],
  },
})
const src = computed(() => resolvePluginAssetUrl(props.src, plugin.value))
</script>

<template>
  <img :src="src" :alt="alt" :width="width" :height="height" />
</template>
