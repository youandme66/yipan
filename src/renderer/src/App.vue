<script setup lang="ts">
import { onMounted, ref } from "vue";
import { mountDesk } from "./desk.js";
const container = ref<HTMLElement>();
onMounted(() => mountDesk(container.value!));
</script>
<template><div ref="container"></div></template>
