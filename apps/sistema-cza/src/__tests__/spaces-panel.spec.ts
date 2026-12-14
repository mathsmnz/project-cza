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
function setup(levelId = 'a') {
  const state = source(empty)
  const explorer = {
    state,
    metadata: source({ names: {} as Record<string, string>, dirty: false, stored: false }),
    rename: vi.fn(),
    save: vi.fn(),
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
      levelId,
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
it('restricts naming to architects and shows published names on the map and in the list', async () => {
  const { wrapper, explorer } = setup()
  await wrapper.get('.expand').trigger('click')
  explorer.state.publish(concave)
  await flushPromises()
  expect(wrapper.find('.edit-name').exists()).toBe(false)
  await wrapper.setProps({ architect: true, canSave: true })
  await wrapper.get('.edit-name input').setValue('Sala')
  expect(explorer.rename).toHaveBeenCalledWith('L', 'Sala')
  await wrapper.get('.edit-name button').trigger('click')
  expect(wrapper.emitted('save')).toHaveLength(1)
  explorer.metadata.publish({ names: { '["0","L"]': 'Sala' }, stored: true, dirty: false })
  await wrapper.setProps({ architect: false })
  expect(wrapper.get('.room').text()).toContain('Sala')
  expect(wrapper.get('.floor-map title').text()).toBe('Sala')
  expect(wrapper.find('.edit-name').exists()).toBe(false)
  wrapper.unmount()
})
it('explains a name completed by the project cache and lets architects confirm it', async () => {
  const { wrapper, explorer } = setup()
  await wrapper.setProps({ architect: true, canSave: true })
  await wrapper.get('.expand').trigger('click')
  explorer.state.publish({
    ...concave,
    regions: [
      {
        ...concave.regions[0]!,
        suggestion: { name: 'Sala e cozinha', source: 'objects', matches: 1 },
      },
    ],
  })
  await flushPromises()
  expect(wrapper.get('.edit-name').text()).toContain('objetos do IFC e por 1 modelo semelhante')
  await wrapper.get('.edit-name button').trigger('click')
  expect(explorer.rename).toHaveBeenCalledWith('L', 'Sala e cozinha')
  wrapper.unmount()
})
it('skips an empty default reference but respects explicit floor selection', async () => {
  const { wrapper, explorer } = setup('')
  await wrapper.get('.expand').trigger('click')
  expect(explorer.open).toHaveBeenLastCalledWith('a')
  explorer.state.publish({ ...empty })
  await flushPromises()
  expect(explorer.open).toHaveBeenLastCalledWith('b')
  explorer.state.publish(concave)
  await flushPromises()
  expect(wrapper.get('legend').text()).toBe('B')
  await wrapper.setProps({ levelId: 'a', inPlan: true })
  explorer.state.publish({ ...empty })
  await flushPromises()
  expect(explorer.open).toHaveBeenLastCalledWith('a')
  expect(wrapper.text()).toContain('Escolha outro nível')
  wrapper.unmount()
})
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
it('moves the x-ray overlay with the list and map and clears it on exit', async () => {
  const { wrapper, explorer } = setup()
  await wrapper.get('.expand').trigger('click')
  explorer.state.publish({
    ...concave,
    regions: [...concave.regions, { ...concave.regions[0]!, id: 'other' }],
  })
  await wrapper.setProps({ globalXray: true })
  expect(explorer.mark).toHaveBeenLastCalledWith('L', true)
  await wrapper.findAll('.room')[1]!.trigger('click')
  expect(explorer.mark).toHaveBeenLastCalledWith('other', true)
  await wrapper.setProps({ globalXray: false })
  expect(explorer.mark).toHaveBeenLastCalledWith(undefined)
  await wrapper
    .findAll('button')
    .find((b) => b.text() === 'Raio X do entorno')!
    .trigger('click')
  await wrapper.get('.floor-map g').trigger('click')
  expect(explorer.mark).toHaveBeenLastCalledWith('L', true)
  expect(explorer.context).toHaveBeenLastCalledWith('L', 'xray')
  await wrapper.get('.expand').trigger('click')
  expect(explorer.mark).toHaveBeenLastCalledWith(undefined)
  wrapper.unmount()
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
