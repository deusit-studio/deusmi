<script lang="ts">
import { defineComponent, computed, reactive, ref, h, type VNode } from 'vue';
import { useThemeStore } from '../../stores/modules/theme';
import { copyText } from '../../utils/tools';

/** 节点：容器可折叠，open 为响应式包装（render 追踪） */
interface JNode {
    key: string;
    value: unknown;
    container: boolean;
    children: JNode[];
    open: { value: boolean };
}

/**
 * JSON 折叠树
 *   - render function 递归生成 jv-node / jv-toggle / jv-item VNode；
 *   - 容器折叠时显示 jv-ellipsis；末节点逗号由 CSS ::after 补；
 *   - jv-light / jv-dark 双主题。
 */
export default defineComponent({
    name: 'JsonViewer',
    props: {
        /** JSON：字符串（自动 parse）或已解析的对象/数组；非 JSON 文本原样展示 */
        raw: { type: [String, Object, Array, Number, Boolean], required: true },
        /** 默认展开深度（0 = 全部折叠） */
        expandDepth: { type: Number, default: 1 },
        /** 显示复制按钮 */
        copyable: { type: Boolean, default: true },
        /** 复制按钮文案（未传回退「复制 JSON」） */
        copyLabel: { type: String, default: '复制 JSON' },
        /** 复制成功按钮文案（未传回退「已复制」） */
        copiedLabel: { type: String, default: '已复制' },
        /** 复制成功提示文案（未传回退「复制成功」） */
        copiedToast: { type: String, default: '复制成功' },
        /** 复制对象时 JSON.stringify 的缩进空格数（默认 4） */
        copyIndent: { type: Number, default: 4 },
        /** 复制按钮颜色（未传则取主题 store 的 currentColor，随主题切换） */
        copyColor: { type: String, default: '' },
    },
    setup(props) {
        const themeStore = useThemeStore();
console.log(themeStore.themeOverrides)
        /** 按钮颜色：传入优先，未传跟随主题 store currentColor */
        const buttonColor = computed(() => props.copyColor || themeStore.currentColor);

        /** 已复制状态（成功 2s 后复位，按钮文案随之切换，同上游） */
        const copied = ref(false);

        /** 复制内容：字符串原样（trim），对象序列化为 JSON（缩进 copyIndent） */
        function copyRaw(): string {
            return typeof props.raw === 'string' ? props.raw.trim() : JSON.stringify(props.raw, null, props.copyIndent);
        }

        function onCopy() {
            copyText(copyRaw(), props.copiedToast).then((ok) => {
                if (!ok) return;
                copied.value = true;
                setTimeout(() => { copied.value = false; }, 2000);
            });
        }

        /** 自动适配：对象/数组直接构造树；字符串尝试 JSON.parse（失败 → 原样文本）；其它基本类型原样展示 */
        const tree = computed<JNode | null>(() => {
            // 已是对象/数组：直接构造树
            if (props.raw !== null && typeof props.raw === 'object') {
                return reactive(build('', props.raw, 0));
            }
            // 字符串：JSON.parse 成功 → 树；失败（非 JSON 文本/报错）→ null 走 pre 分支
            if (typeof props.raw === 'string') {
                try {
                    return reactive(build('', JSON.parse(props.raw), 0));
                } catch {
                    return null;
                }
            }
            // 数字/布尔/null：无法折叠
            return null;
        });

        function build(key: string, value: unknown, depth: number): JNode {
            if (value !== null && typeof value === 'object') {
                const entries = Array.isArray(value)
                    ? value.map((v, i) => [String(i), v] as const)
                    : Object.entries(value as Record<string, unknown>);
                return {
                    key,
                    value,
                    container: true,
                    children: entries.map(([k, v]) => build(k, v, depth + 1)),
                    open: { value: depth < props.expandDepth },
                };
            }
            return { key, value, container: false, children: [], open: { value: true } };
        }

        /** 叶子值文本（字符串带引号，同上游 JsonString） */
        function leafText(v: unknown): string {
            if (typeof v === 'string') return `"${v}"`;
            if (v === null) return 'null';
            if (typeof v === 'number' || typeof v === 'boolean') return String(v);
            return '';
        }

        /** 叶子着色 class */
        function leafClass(v: unknown): string {
            if (v === null) return 'jv-item jv-null';
            if (typeof v === 'string') return 'jv-item jv-string';
            if (typeof v === 'number') return 'jv-item jv-number';
            return 'jv-item jv-boolean';
        }

        /** 递归渲染单个节点（同上游 JsonBox + JsonObject/JsonArray） */
        function renderNode(node: JNode): VNode {
            if (!node.container) {
                const children: VNode[] = [];
                // 透明占位：与容器行的箭头同宽（10px + 2px margin），同级 key 对齐
                children.push(h('span', { class: 'jv-toggle jv-spacer' }));
                if (node.key) children.push(h('span', { class: 'jv-key' }, `${node.key}:`));
                children.push(h('span', { class: leafClass(node.value) }, leafText(node.value)));
                return h('div', { class: { 'jv-node': true, toggle: true } }, children);
            }

            const isArray = Array.isArray(node.value);
            const children: VNode[] = [];
            // 折叠箭头
            children.push(
                h('span', {
                    class: { 'jv-toggle': true, open: node.open.value },
                    onClick: () => { node.open.value = !node.open.value; },
                }),
            );
            if (node.key) children.push(h('span', { class: 'jv-key' }, `${node.key}:`));
            children.push(h('span', { class: 'jv-item ' + (isArray ? 'jv-array' : 'jv-object') }, isArray ? '[' : '{'));
            if (node.open.value) {
                children.push(...node.children.map(renderNode));
            } else if (node.children.length) {
                children.push(h('span', {
                    class: 'jv-ellipsis',
                    onClick: () => { node.open.value = true; },
                }, '...'));
            }
            children.push(h('span', { class: 'jv-item ' + (isArray ? 'jv-array' : 'jv-object') }, isArray ? ']' : '}'));
            return h('div', { class: { 'jv-node': true, toggle: true } }, children);
        }

        return () => {
            // 走到这里说明解析失败或基本类型：字符串原样展示，数字/布尔转文本
            if (!tree.value) {
                return h('pre', { class: 'jv-raw' }, String(props.raw));
            }
            const root: VNode[] = [];
            if (props.copyable) {
                root.push(
                    h('span', {
                        class: { 'jv-button': true, copied: copied.value },
                        style: { color: buttonColor.value },
                        onClick: onCopy,
                    }, copied.value ? props.copiedLabel : props.copyLabel),
                );
            }
            // 根值同样过 renderNode：包一层 .jv-node（层级缩进 + 根容器自带折叠图标）
            root.push(renderNode(tree.value));
            return h('div', {
                class: ['jv-container', themeStore.isDark ? 'jv-dark' : 'jv-light', props.copyable ? 'jv-copyable' : ''],
            }, root);
        };
    },
});
</script>

<style>
.jv-container {
    position: relative;
    font-family: Consolas, Menlo, Courier, monospace;
    font-size: 13px;
    line-height: 1.6;
    white-space: nowrap;
    color: #525252;
}
.jv-container.jv-dark {
    color: #abb2bf;
}

.jv-raw {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-all;
    font-size: 12px;
    line-height: 1.6;
}

.jv-key {
    color: #111;
    margin-right: 4px;
}
.jv-dark .jv-key {
    color: #fff;
}

/* 值按类型着色 */
.jv-item.jv-string {
    color: #42b983;
    white-space: normal;
    word-break: break-word;
}
.jv-item.jv-number,
.jv-item.jv-boolean {
    color: #fc1e70;
}
.jv-item.jv-object,
.jv-item.jv-array {
    color: #111;
}
.jv-dark .jv-item.jv-object,
.jv-dark .jv-item.jv-array {
    color: #fff;
}
.jv-item.jv-null {
    color: #98989d;
}

/* 折叠箭头 */
.jv-toggle {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 2px;
    cursor: pointer;
    background-image: url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjE2Ij48cG9seWdvbiBwb2ludHM9IjAsMCA4LDggMCwxNiIgc3R5bGU9ImZpbGw6IzY2NiIvPjwvc3ZnPg==');
    background-repeat: no-repeat;
    background-size: contain;
    background-position: center center;
    transition: transform 0.1s;
}
.jv-toggle.open {
    transform: rotate(90deg);
}
/* 叶子节点透明占位：与容器行箭头同宽，同级 key 对齐 */
.jv-toggle.jv-spacer {
    background-image: none;
    cursor: default;
}

/* 折叠时的 ... 提示 */
.jv-ellipsis {
    display: inline-block;
    line-height: 0.9;
    font-size: 0.9em;
    padding: 0 4px 2px;
    margin: 0 4px;
    border-radius: 3px;
    cursor: pointer;
    user-select: none;
}
.jv-light .jv-ellipsis {
    color: #999;
    background-color: #eee;
}
.jv-dark .jv-ellipsis {
    color: #f8f8f8;
    background-color: #2c3e50;
}

/* 节点：逗号自动补，末节点不加 */
.jv-node {
    position: relative;
}
.jv-node::after {
    content: ',';
}
.jv-node:last-of-type::after {
    content: '';
}

.jv-node .jv-node {
    margin-left: 25px;
}

/* 复制按钮：颜色由内联 style（prop color / 主题 store currentColor）控制 */
.jv-button {
    position: absolute;
    top: 10px;
    right: 10px;
    cursor: pointer;
    font-size: 11px;
    z-index: 5;
}
/* 复制成功后：文字变淡且不可再点 */
.jv-button.copied {
    opacity: 0.4;
    cursor: default;
}
</style>