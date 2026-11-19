import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { UiProjectDropdown } from "../src";

describe("legacy project dropdown interactions", () => {
  it("supports arrow navigation, returns focus on selection and dismisses with Escape", async () => {
    const wrapper = mount(UiProjectDropdown, {
      attachTo: document.body,
      props: {
        projects: [
          { id: "a", name: "Casa A" },
          { id: "b", name: "Casa B" },
        ],
        selectedId: "a",
        prominent: true,
      },
    });
    try {
      const trigger = wrapper.get("button[aria-expanded]");
      await trigger.trigger("keydown", { key: "ArrowDown" });
      const options = wrapper.findAll("li button");
      expect(document.activeElement).toBe(options[0]!.element);
      await options[0]!.trigger("keydown", { key: "ArrowDown" });
      expect(document.activeElement).toBe(options[1]!.element);
      await options[1]!.trigger("click");
      expect(wrapper.emitted("select")).toEqual([["b"]]);
      expect(document.activeElement).toBe(trigger.element);
      expect(trigger.attributes("aria-expanded")).toBe("false");
      await trigger.trigger("click");
      await wrapper.get("li button").trigger("keydown", { key: "Escape" });
      expect(trigger.attributes("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(trigger.element);
    } finally {
      wrapper.unmount();
    }
  });

  it("closes on an outside click without changing the project", async () => {
    const wrapper = mount(UiProjectDropdown, {
      attachTo: document.body,
      props: {
        projects: [{ id: "a", name: "Casa A" }],
        selectedId: "a",
      },
    });
    try {
      await wrapper.get("button").trigger("click");
      document.body.click();
      await wrapper.vm.$nextTick();
      expect(
        wrapper.get("button[aria-expanded]").attributes("aria-expanded"),
      ).toBe("false");
      expect(wrapper.emitted("select")).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });
});
