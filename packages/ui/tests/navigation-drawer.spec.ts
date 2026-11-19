import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import { UiNavigationDrawer } from "../src/index";
let wrapper: ReturnType<typeof mount>;
let onChange: (() => void) | undefined;
const media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
beforeEach(() => {
  media.matches = false;
  media.addEventListener.mockImplementation((_event, listener) => { onChange = listener; });
  media.removeEventListener.mockClear();
  vi.stubGlobal("matchMedia", () => media);
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { wrapper?.unmount(); document.body.innerHTML = ""; vi.unstubAllGlobals(); });
function render() {
  wrapper = mount({
    components: { UiNavigationDrawer },
    setup() { return { open: ref(false) }; },
    template: `<button @click="open = true">Abrir</button><UiNavigationDrawer v-if="open" @close="open = false"><a href="#projects">Projetos</a></UiNavigationDrawer>`,
  }, { attachTo: document.body });
  return wrapper;
}
it("unmounts closed navigation and restores focus after Escape", async () => {
  const host = render();
  expect(document.querySelector('a')).toBeNull();
  const opener = host.find('button');
  opener.element.focus();
  await opener.trigger('click');
  const dialog = document.querySelector('dialog')!;
  expect(dialog.open).toBe(true);
  expect(dialog.classList.contains('cza-navigation-drawer')).toBe(true);
  expect(document.activeElement?.tagName).toBe('H2');
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  await nextTick();
  expect(document.querySelector('dialog')).toBeNull();
  expect(document.activeElement).toBe(opener.element);
});
it("dismisses mobile navigation when resizing to desktop and removes its listener", async () => {
  const host = render();
  await host.find('button').trigger('click');
  media.matches = true;
  onChange!();
  await nextTick();
  expect(document.querySelector('dialog')).toBeNull();
  expect(media.removeEventListener).toHaveBeenCalledWith('change', onChange);
});
