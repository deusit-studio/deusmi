import { h, type VNode } from 'vue';
import { useThemeStore } from '../stores/modules/theme';
import { mask } from './tools';

/**
 * 把 Naive UI Select 的下拉选项渲染为两行（脱敏账号 + 备注小字）。
 *
 * Naive UI 的 per-option `render` 会把「默认 option 节点」传进来（node），
 * 该节点的 props 上带有 onClick（点击后选中并收起下拉）、class（padding /
 * hover / 选中态）等关键样式与事件。这里用 h() 重建节点：保留原 props
 * （事件与样式），仅把内容替换成两行，避免丢掉默认样式或点击行为。
 *
 * 文字颜色直接硬编码 hex（按 .dark 类区分明暗），不依赖 UnoCSS 工具类
 * （.ts 里 h() 字符串中的类不会被扫描生成），也不依赖菜单上的 CSS 变量，
 * 从而避免浅色主题下文字颜色异常、与底色一致而看不清。
 */
export function renderAccountOption(node: VNode, account: string, remark?: string): VNode {
    const props = (node.props ?? {}) as Record<string, unknown>;
    const dark = useThemeStore().isDark;
    const textColor = dark ? 'rgba(255, 255, 255, 0.82)' : '#333639';
    const mutedColor = dark ? 'rgba(255, 255, 255, 0.55)' : '#6b7280';

    return h(
        node.type as string,
        props,
        [
            h('div', { style: { display: 'flex', flexDirection: 'column', lineHeight: '1.3' } }, [
                h('span', { style: { fontSize: '14px', color: textColor } }, mask(account, 3, 4)),
                remark
                    ? h('span', { style: { fontSize: '12px', color: mutedColor } }, remark)
                    : null,
            ]),
        ],
    );
}
