import { createPinia } from 'pinia';
import { createPersistedState } from 'pinia-plugin-persistedstate';
import { isDev } from '@/utils/env';
import { createStorage } from '@/utils/tauriTools';

const store = createPinia();

const storage = createStorage(!isDev);

store.use(createPersistedState({ storage }));

// 自动注入所有 pinia 模块
const files = import.meta.glob<{ default: Record<string, any> }>(
    './modules/*.{js,ts}',
    { eager: true }
);

const modules: Record<string, Record<string, any>> = {};

Object.keys(files).forEach((key) => {
    const name = key.replace(/^.*\/([^/]+)\.(js|ts)$/, '$1');
    modules[name] = files[key].default;
});

export { store, modules };

export default store;