import { onMounted, onUnmounted } from 'vue'

const CLASS = 'window-blurred'

/**
 * 窗口失焦时给 <html> 加 class，用于覆盖 CSS :hover 的"卡住"状态
 * 兼容 Web 与 Tauri
 */
export function useWindowBlur() {
    const onBlur = () => document.documentElement.classList.add(CLASS)
    const onFocus = () => document.documentElement.classList.remove(CLASS)

    onMounted(() => {
        window.addEventListener('blur', onBlur)
        window.addEventListener('focus', onFocus)
    })

    onUnmounted(() => {
        window.removeEventListener('blur', onBlur)
        window.removeEventListener('focus', onFocus)
        document.documentElement.classList.remove(CLASS)
    })
}