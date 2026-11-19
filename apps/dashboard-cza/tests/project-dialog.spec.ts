import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import EditProject from '../src/components/dashboard/modals/project/EditProject.vue'

const cleanups: Array<() => void> = []
function track<T extends { unmount: () => void }>(wrapper: T): T {
  cleanups.push(() => wrapper.unmount())
  return wrapper
}
beforeEach(() => {
  // JSDOM has no browser top layer. Test lifecycle here; native focus containment
  // and inertness still require a real-browser check.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
afterEach(() => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((cleanup) => cleanup())
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('project dialog integration', () => {
  it('does not mutate project members before saving and permits retry after failure', async () => {
    const project = {
      id: 'p1',
      name: 'Casa',
      description: '',
      userIds: ['u1'],
      createdAt: '',
      updatedAt: '',
    }
    const wrapper = track(
      mount(EditProject, {
        props: { currentProject: project, availableUsers: [] },
        attachTo: document.body,
      }),
    )
    const form = document.querySelector('form')!
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(wrapper.emitted('edit-project')).toHaveLength(1)
    const args = wrapper.emitted('edit-project')![0]!
    expect((args[0] as typeof project).userIds).not.toBe(project.userIds)
    ;(args[2] as () => void)()
    await nextTick()
    expect(document.body.textContent).toContain('Não foi possível salvar')
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(wrapper.emitted('edit-project')).toHaveLength(2)
  })
})
