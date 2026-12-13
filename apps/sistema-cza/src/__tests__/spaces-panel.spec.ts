import { expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import SpacePanel from '@cza/ifc/spaces/SpacePanel.vue'
import { empty, partial, concave } from '@cza/ifc/spaces/examples'

function source<T>(initial: T) {
  let notify: (value: T) => void = () => {}
  return {
    value: initial,
    subscribe(fn: typeof notify) {
      notify = fn
      fn(initial)
      return () => {
        notify = () => {}
      }
    },
    publish(next: T) {
      this.value = next
      notify(next)
    },
  }
}
function setup() {
  const state = source(empty)
  const explorer = {
    state,
    available: source(true),
    open: vi.fn(),
    close: vi.fn(),
    mark: vi.fn(),
    context: vi.fn(),
    attach: vi.fn(),
    dispose: vi.fn(),
  }
  const focus = vi.fn()
  const wrapper = mount(SpacePanel, {
    props: {
      explorer,
      plans: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
      ],
      levelId: 'a',
      inPlan: false,
      disabled: false,
      canGoBack: false,
      focus,
      back: vi.fn(),
      changePlan: vi.fn(),
    },
  })
  return { wrapper, explorer, focus }
}
it('keeps partial and empty floors usable without offering unsafe actions', async () => {
  const { wrapper, explorer } = setup()
  expect(explorer.open).not.toHaveBeenCalled()
  await wrapper.get('.expand').trigger('click')
  expect(explorer.open).toHaveBeenCalledWith('a')
  expect(wrapper.text()).toContain('Nenhum ambiente')
  explorer.state.publish(partial)
  await flushPromises()
  expect(wrapper.text()).toContain('Identificação parcial')
  expect(wrapper.text()).toContain('Enquadrar')
  expect(wrapper.text()).not.toContain('Entrar')
  await wrapper.findAll('.room')[1]!.trigger('click')
  expect(wrapper.text()).not.toContain('Enquadrar')
  await wrapper.setProps({ levelId: 'b' })
  expect(explorer.open).toHaveBeenLastCalledWith('b')
  wrapper.unmount()
  expect(explorer.close).toHaveBeenCalled()
})
it('uses an interior view and releases contextual effects for measurements and plan mode', async () => {
  const { wrapper, explorer, focus } = setup()
  await wrapper.get('.expand').trigger('click')
  explorer.state.publish(concave)
  await flushPromises()
  await wrapper.get('.enter').trigger('click')
  await flushPromises()
  expect(focus).toHaveBeenCalledWith(
    expect.objectContaining({ eye: [1, 1.55, 3], target: [1, 1.55, 1] }),
  )
  await wrapper
    .findAll('button')
    .find((b) => b.text() === 'Isolar')!
    .trigger('click')
  expect(explorer.context).toHaveBeenLastCalledWith('L', 'isolate')
  await wrapper.setProps({ measuring: true })
  expect(explorer.context).toHaveBeenLastCalledWith('L', undefined)
  await wrapper.setProps({ inPlan: true, measuring: false })
  expect(explorer.mark).toHaveBeenLastCalledWith('L')
  await wrapper.setProps({ disabled: true })
  expect(explorer.mark).toHaveBeenLastCalledWith(undefined)
  wrapper.unmount()
})
