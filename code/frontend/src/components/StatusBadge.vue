<template>
  <span class="badge" :style="badgeStyle">
    <span class="badge__dot" aria-hidden="true"></span>
    {{ meta.label }}
  </span>
</template>

<script setup>
import { computed } from "vue";
import { ORDER_STATUS, BAG_STATUS, statusMeta } from "../constants/status.js";

const props = defineProps({
  status: { type: String, required: true },
  kind: { type: String, default: "order" } // order | bag
});

const meta = computed(() =>
  statusMeta(props.kind === "bag" ? BAG_STATUS : ORDER_STATUS, props.status)
);

// Each status gets its own ink, derived from the shared status colours but softened
// into tinted surfaces so the interface stays calm.
const TINTS = {
  CREATED:         { bg: "#f0f2f4", line: "#d8dde3", ink: "#4a5766" },
  PICKED_UP:       { bg: "#eef4fb", line: "#cddff2", ink: "#2c5f93" },
  IN_TRANSIT:      { bg: "#fbf1e9", line: "#f0d9c5", ink: "#a25522" },
  OUT_FOR_DELIVERY:{ bg: "#f6f0fa", line: "#e3d2ee", ink: "#6f4389" },
  DELIVERED:       { bg: "#eaf5ef", line: "#cbe6d8", ink: "#2c7455" },
  OPEN:            { bg: "#eef4fb", line: "#cddff2", ink: "#2c5f93" },
  SEALED:          { bg: "#eaf5ef", line: "#cbe6d8", ink: "#2c7455" },
  ARRIVED:         { bg: "#f6f0fa", line: "#e3d2ee", ink: "#6f4389" },
  OPENED:          { bg: "#f0f2f4", line: "#d8dde3", ink: "#4a5766" },
  BROKEN:          { bg: "#faf0ef", line: "#f0cfcd", ink: "#a43e3a" },
  LOST:            { bg: "#f8ecec", line: "#e8c4c4", ink: "#8e2c2c" }
};

const badgeStyle = computed(() => {
  const t = TINTS[props.status] ?? { bg: "#f0f2f4", line: "#d8dde3", ink: "#4a5766" };
  return {
    "--badge-bg": t.bg,
    "--badge-line": t.line,
    "--badge-ink": t.ink
  };
});
</script>
