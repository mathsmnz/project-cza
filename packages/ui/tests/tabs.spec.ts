import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { UiTabs } from "../src/index";

describe("UiTabs", () => {
  it("supports arrow, Home, and End navigation with one tab stop", async () => {
    const wrapper = mount(
      {
        components: { UiTabs },
        data: () => ({ selected: "users" }),
        template: `<UiTabs v-model="selected" label="Registros" :items="[{value:'users',label:'Usuários'}, {value:'invites',label:'Convites'}, {value:'recovery',label:'Recuperação'}]" />`,
      },
      { attachTo: document.body },
    );
    const tabs = wrapper.findAll("button");
    await tabs[0]!.trigger("keydown", { key: "ArrowRight" });
    expect(tabs[1]!.attributes("aria-selected")).toBe("true");
    expect(wrapper.findAll('[tabindex="0"]')).toHaveLength(1);
    expect(document.activeElement).toBe(tabs[1]!.element);
    await tabs[1]!.trigger("keydown", { key: "End" });
    expect(tabs[2]!.attributes("aria-selected")).toBe("true");
    await tabs[2]!.trigger("keydown", { key: "Home" });
    expect(tabs[0]!.attributes("aria-selected")).toBe("true");
    await tabs[0]!.trigger("keydown", { key: "ArrowLeft" });
    expect(tabs[2]!.attributes("aria-selected")).toBe("true");
    wrapper.unmount();
  });
});
