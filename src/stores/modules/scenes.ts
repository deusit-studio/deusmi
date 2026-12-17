import { ref } from 'vue';
import { defineStore } from 'pinia';
import { getMiotClient } from '@deusmi/miot';
import type { Scene } from '../../types';

export const useScenesStore = defineStore('scenes', () => {
  const scenes = ref<Scene[]>([]);
  const loaded = ref(false);
  const runningId = ref('');

  async function sync() {
    scenes.value = await getMiotClient().scene.getScenes();
    loaded.value = true;
  }

  async function run(id: string) {
    runningId.value = id;
    try {
      await getMiotClient().scene.runScene(id);
    } finally {
      runningId.value = '';
    }
  }

  async function addScene(s: Scene) {
    await getMiotClient().scene.addScene(s);
    await sync();
  }

  async function updateScene(s: Scene) {
    await getMiotClient().scene.updateScene(s);
    await sync();
  }

  async function deleteScene(id: string) {
    await getMiotClient().scene.deleteScene(id);
    await sync();
  }

  return { scenes, loaded, runningId, sync, run, addScene, updateScene, deleteScene };
});
