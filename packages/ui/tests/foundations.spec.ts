import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { UiButton } from "../src/index";
import { UiField } from "../src/index";
import { UiDialog } from "../src/index";
import { UiPagination } from "../src/index";
import { UiToast as ToastNotification } from "../src/index";

const cleanups: Array<() => void> = [];
function track<T extends { unmount: () => void }>(wrapper: T): T {
  cleanups.push(() => wrapper.unmount());
  return wrapper;
}
beforeEach(() => {
  // JSDOM has no browser top layer. Test lifecycle here; native focus containment
  // and inertness still require a real-browser check.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((cleanup) => cleanup());
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("shared UI foundations", () => {
  it("defaults buttons to non-submit and prevents activation while busy", async () => {
    const onClick = vi.fn();
    const wrapper = track(
      mount(UiButton, { props: { busy: true }, attrs: { onClick } }),
    );
    expect(wrapper.attributes("type")).toBe("button");
    await wrapper.trigger("click");
    expect(onClick).not.toHaveBeenCalled();
    expect(wrapper.attributes("aria-busy")).toBe("true");
    await wrapper.setProps({ busy: false });
    await wrapper.trigger("click");
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("connects unique labels, help, and validation text to native controls", () => {
    const wrapper = track(
      mount({
        components: { UiField },
        template: `<div><UiField v-for="n in 2" :key="n" v-slot="field" label="Nome" hint="Ajuda" error="Obrigatório"><input :id="field.id" :aria-describedby="field.describedBy" :aria-invalid="field.invalid" /></UiField></div>`,
      }),
    );
    const inputs = wrapper.findAll("input");
    expect(inputs[0]!.attributes("id")).not.toBe(inputs[1]!.attributes("id"));
    for (const input of inputs) {
      expect(
        wrapper.find(`label[for="${input.attributes("id")}"]`).text(),
      ).toBe("Nome");
      expect(input.attributes("aria-invalid")).toBe("true");
      for (const id of input.attributes("aria-describedby")!.split(" ")) {
        expect(wrapper.find(`[id="${id}"]`).exists()).toBe(true);
      }
    }
  });

  it("disables pagination at boundaries and during loading", async () => {
    const wrapper = track(
      mount(UiPagination, { props: { page: 0, totalPages: 2, count: 10 } }),
    );
    const buttons = wrapper.findAll("button");
    expect(buttons[0]!.attributes("disabled")).toBeDefined();
    await buttons[1]!.trigger("click");
    expect(wrapper.emitted("change")).toEqual([[1]]);
    await wrapper.setProps({ page: 1, busy: true });
    expect(
      buttons.every((button) => button.attributes("disabled") !== undefined),
    ).toBe(true);
  });

  it("opens a named dialog, guards busy dismissal, and restores focus", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const wrapper = mount(UiDialog, {
      props: { title: "Editar", busy: true },
      attachTo: document.body,
    });
    const dialog = document.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    expect(document.activeElement?.textContent).toBe("Editar");
    expect(dialog.getAttribute("aria-labelledby")).toBe(
      document.activeElement?.id,
    );
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(wrapper.emitted("close")).toBeUndefined();
    await wrapper.setProps({ busy: false });
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(wrapper.emitted("close")).toHaveLength(1);
    wrapper.unmount();
    expect(document.activeElement).toBe(opener);
  });

  it("shows initially visible toasts and pauses expiry for keyboard focus", async () => {
    vi.useFakeTimers();
    const wrapper = track(
      mount(ToastNotification, {
        props: { show: true, message: "Salvo", duration: 1000 },
        attachTo: document.body,
      }),
    );
    expect(document.body.textContent).toContain("Salvo");
    vi.advanceTimersByTime(400);
    const toast = document.querySelector(".cza-toast")!;
    toast.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    vi.advanceTimersByTime(2000);
    expect(wrapper.emitted("close")).toBeUndefined();
    toast.dispatchEvent(
      new FocusEvent("focusout", { bubbles: true, relatedTarget: null }),
    );
    vi.advanceTimersByTime(600);
    await nextTick();
    expect(wrapper.emitted("close")).toHaveLength(1);
    expect(document.querySelector(".cza-toast")).toBeNull();
  });

  it("cleans up notification timers on unmount and supports persistent feedback", async () => {
    vi.useFakeTimers();
    const wrapper = mount(ToastNotification, {
      props: { show: true, message: "Aviso", duration: 0 },
    });
    vi.advanceTimersByTime(60000);
    expect(wrapper.emitted("close")).toBeUndefined();
    await wrapper.setProps({ duration: 1000 });
    wrapper.unmount();
    vi.advanceTimersByTime(2000);
    expect(wrapper.emitted("close")).toBeUndefined();
  });
});
