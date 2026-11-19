<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from "vue";
const props = defineProps<{
  projects: readonly { id: string | number; name: string }[];
  selectedId?: string | number;
  prominent?: boolean;
}>();
const emit = defineEmits<{ select: [id: string | number] }>();
const expanded = ref(false);
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const menuId = useId();
function isExpanded(): boolean {
  return expanded.value;
}
function toggle() {
  expanded.value = !expanded.value;
}
function close(restore = false) {
  expanded.value = false;
  if (restore) trigger.value?.focus();
}
async function openWithKeyboard() {
  expanded.value = true;
  await nextTick();
  menu.value?.querySelector<HTMLButtonElement>("button")?.focus();
}
function choose(id: string | number) {
  close(true);
  emit("select", id);
}
function outside(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node)) close();
}
function move(event: KeyboardEvent) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const buttons = Array.from(
    menu.value?.querySelectorAll<HTMLButtonElement>("button") ?? [],
  );
  if (!buttons.length) return;
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const index =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : (current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) %
          buttons.length;
  buttons[index]?.focus();
}
function focusOut(event: FocusEvent) {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node))
    close();
}
onMounted(() => document.addEventListener("click", outside));
onBeforeUnmount(() => document.removeEventListener("click", outside));
</script>
<template>
  <div
    ref="root"
    class="cza-project-dropdown"
    :class="{ 'cza-project-dropdown--prominent': prominent }"
    @keydown.esc.stop.prevent="close(true)"
    @focusout="focusOut"
  >
    <button
      ref="trigger"
      type="button"
      class="cza-project-dropdown-trigger"
      :aria-expanded="isExpanded()"
      :aria-controls="menuId"
      @click="toggle"
      @keydown.down.prevent="openWithKeyboard"
    >
      <span>{{
        props.projects.find((project) => project.id === selectedId)?.name ||
        "Selecionar projeto"
      }}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        :class="{ 'is-expanded': isExpanded() }"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M19 9l-7 7-7-7"
        />
      </svg>
    </button>
    <Transition name="cza-project-dropdown">
      <div
        v-if="isExpanded()"
        :id="menuId"
        ref="menu"
        class="cza-project-dropdown-menu"
        @keydown="move"
      >
        <ul aria-label="Projetos">
          <li v-for="project in projects" :key="project.id">
            <button
              type="button"
              :aria-current="project.id === selectedId ? 'true' : undefined"
              @click="choose(project.id)"
            >
              {{ project.name }}
            </button>
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>
