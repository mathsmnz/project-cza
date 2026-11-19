import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GroupsCard from '../src/components/editor/GroupsCard.vue'
import PlantsCard from '../src/components/editor/PlantsCard.vue'
import ComboEditor from '../src/components/editor/modals/ComboEditor.vue'
import BaseModelEditor from '../src/components/editor/modals/BaseModelEditor.vue'

const cleanups: (() => void)[] = []
function keep<T extends { unmount(): void }>(wrapper: T): T {
  cleanups.push(() => wrapper.unmount())
  return wrapper
}
beforeEach(() => {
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
    .forEach((fn) => fn())
})
const global = { stubs: { teleport: true } }

describe('configuration editor presentation', () => {
  it('uses separate native buttons for selecting and editing a group', async () => {
    const group = { id: 'group-1', label: 'Quartos', combos: [] } as any
    const wrapper = keep(mount(GroupsCard, { props: { groups: [group], selectedGroup: group } }))
    const select = wrapper.get('button[aria-pressed="true"]')
    await select.trigger('click')
    expect(wrapper.emitted('selectGroup')).toEqual([[group]])
    await wrapper.get('button[aria-label="Editar grupo Quartos"]').trigger('click')
    expect(wrapper.emitted('editGroup')).toEqual([[group]])
    expect(wrapper.emitted('selectGroup')).toHaveLength(1)
  })

  it('disables IFC association until a base exists while keeping other plant actions available', async () => {
    const selection = { id: 'plant-1', label: 'Casa', hasImage: false, hasIfc: false } as any
    const wrapper = keep(
      mount(PlantsCard, { props: { selections: [selection], hasBaseFile: false } }),
    )
    const ifc = wrapper.get('button[aria-label="Associar ou editar IFC de Casa"]')
    expect(ifc.attributes('disabled')).toBeDefined()
    await ifc.trigger('click')
    expect(wrapper.emitted('editIfc')).toBeUndefined()
    await wrapper.setProps({ hasBaseFile: true })
    await ifc.trigger('click')
    expect(wrapper.emitted('editIfc')).toEqual([['plant-1']])
    expect(wrapper.text()).toContain('Sem imagem')
  })

  it('keeps combo edits local until submit and preserves compatibility parsing', async () => {
    const combo = { label: 'Quarto', associated: 'quarto', compat: ['garagem'] }
    const wrapper = keep(mount(ComboEditor, { props: { combo }, global }))
    await wrapper.get('input').setValue('Dois quartos')
    await wrapper.get('#compat').setValue(' garagem, varanda, ')
    expect(combo.label).toBe('Quarto')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('save')).toEqual([
      [{ label: 'Dois quartos', associated: 'quarto', compat: ['garagem', 'varanda'] }],
    ])
  })

  it('shows save errors inside the base dialog and guards repeated submissions while busy', async () => {
    const wrapper = keep(
      mount(BaseModelEditor, {
        props: {
          baseCost: 100,
          baseValue: 10,
          baseArea: 10,
          baseResidents: 2,
          baseIfcFileId: 'base.ifc',
          busy: true,
          error: 'Falha ao salvar',
        },
        global,
      }),
    )
    expect(wrapper.get('dialog [role="alert"]').text()).toContain('Falha ao salvar')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('save')).toBeUndefined()
    await wrapper.setProps({ busy: false })
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('save')).toEqual([
      [{ baseCost: 100, baseValue: 10, baseArea: 10, baseResidents: 2, baseIfcFileId: 'base.ifc' }],
    ])
    for (const input of wrapper.findAll('input')) {
      expect(wrapper.find(`label[for="${input.attributes('id')}"]`).exists()).toBe(true)
    }
  })
})
