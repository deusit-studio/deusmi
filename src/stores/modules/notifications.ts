import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import { getMiotClient } from '@deusmi/miot';
import type { NotificationItem } from '../../types';

export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<NotificationItem[]>([]);
  const loaded = ref(false);

  const unreadCount = computed(() => items.value.filter((n) => !n.read).length);

  async function sync() {
    items.value = await getMiotClient().notification.getNotifications();
    loaded.value = true;
  }

  async function markRead(id: string) {
    const n = items.value.find((x) => x.id === id);
    if (n && !n.read) {
      n.read = true;
      await getMiotClient().notification.setNotificationRead(id);
    }
  }

  async function markAllRead() {
    items.value.forEach((n) => (n.read = true));
    await getMiotClient().notification.markAllNotificationsRead();
  }

  return { items, loaded, unreadCount, sync, markRead, markAllRead };
});
