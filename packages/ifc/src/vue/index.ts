import { onBeforeUnmount, onMounted, readonly, shallowRef } from 'vue'
import { createIfcViewer, type Readable } from '../core/index'
export function useIfcState<T>(source: Readable<T>) {
  const state = shallowRef(source.value)
  const unsubscribe = source.subscribe((value) => {
    state.value = value
  })
  onBeforeUnmount(unsubscribe)
  return readonly(state)
}
export function useIfcViewer(
  container: { readonly value: HTMLElement | null },
  options: Parameters<typeof createIfcViewer>[0] = {},
) {
  const viewer = createIfcViewer(options)
  const state = useIfcState(viewer.state)
  onMounted(() => {
    if (container.value)
      void viewer.initialize(container.value).catch(() => {
        /* exposed through state */
      })
  })
  onBeforeUnmount(() => {
    void viewer.dispose()
  })
  return { viewer, state }
}
