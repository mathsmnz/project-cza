import vue from "@vitejs/plugin-vue";

export default {
  plugins: [vue()],
  test: {
    environment: "jsdom",
    include: ["tests/**/*.spec.ts"],
    clearMocks: true,
  },
};
