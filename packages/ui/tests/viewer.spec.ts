import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { UiViewerControls, UiToast } from "../src";

describe("viewer presentation", () => {
  it("labels levels and emits the selected ID without owning viewer behavior", async () => {
    const wrapper = mount(UiViewerControls, {
      props: {
        plans: [{ id: "ground", name: "Térreo" }],
        modelValue: "",
      },
    });
    const select = wrapper.get("select");
    expect(wrapper.get("label").attributes("for")).toBe(
      select.attributes("id"),
    );
    await select.setValue("ground");
    expect(wrapper.emitted("update:modelValue")).toEqual([["ground"]]);
    await wrapper.setProps({ disabled: true });
    expect(select.element.disabled).toBe(true);
    wrapper.unmount();
  });

  it("announces an empty level list without a permanent loading message", () => {
    const wrapper = mount(UiViewerControls, {
      props: { plans: [], modelValue: "" },
    });
    const select = wrapper.get("select");
    expect(select.element.disabled).toBe(true);
    const hint = wrapper.get(`[id="${select.attributes("aria-describedby")}"]`);
    expect(hint.text()).toContain("Nenhum nível");
    wrapper.unmount();
  });

  it("keeps modal notifications inside their host instead of teleporting behind the top layer", () => {
    const wrapper = mount(UiToast, {
      props: {
        inline: true,
        show: true,
        message: "Falha ao salvar",
        mode: "error",
        duration: 0,
      },
    });
    expect(wrapper.get('[role="alert"]').text()).toContain("Falha ao salvar");
    wrapper.unmount();
  });
});
