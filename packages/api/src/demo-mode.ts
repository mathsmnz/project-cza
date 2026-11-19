// Vite replaces this value at build time. Disabled unless explicitly enabled.
interface DemoEnvironment {
  readonly VITE_DEMO_MODE?: string;
}
declare global {
  interface ImportMetaEnv extends DemoEnvironment {}
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";
