import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { UiLoginForm } from "../src/index";

describe("shared login form", () => {
  it("emits credentials without owning authentication and blocks busy submission", async () => {
    const wrapper = mount(UiLoginForm);
    await wrapper.find('input[type="email"]').setValue("demo@example.com");
    await wrapper.find('input[type="password"]').setValue("test-password");
    await wrapper.find("form").trigger("submit");
    expect(wrapper.emitted("submit")).toEqual([
      [{ email: "demo@example.com", password: "test-password" }],
    ]);
    await wrapper.setProps({ busy: true });
    await wrapper.find("form").trigger("submit");
    expect(wrapper.emitted("submit")).toHaveLength(1);
    expect(wrapper.find("button").attributes("disabled")).toBeDefined();
    expect(
      wrapper
        .findAll("input")
        .every((input) => input.attributes("disabled") !== undefined),
    ).toBe(true);
    wrapper.unmount();
  });
});
