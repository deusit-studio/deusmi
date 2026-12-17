import { addCollection } from '@iconify/vue';
import { icons as lineMdIcons } from '@iconify-json/line-md';
import { icons as mdiIcons } from '@iconify-json/mdi';

// 菜单图标是后端动态下发的 iconify 字符串（如 mdi:crown），
// 运行时用 Icon 组件解析；先把已安装的图标集注入，避免联网拉取（Tauri 离线可用）。
addCollection(mdiIcons);
addCollection(lineMdIcons);

export { Icon } from '@iconify/vue';
