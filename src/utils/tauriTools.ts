import { SHA256, AES, Utf8 } from 'crypto-es'
import { useSettingStore } from '@/stores/modules/setting'
import { name } from '../../package.json'

/* ---------------- 延迟获取密钥 ---------------- */

/** 在真正需要时才获取 deviceId 并派生密钥，避免模块顶层调用 useStore() */
function getSecretKey(): string {
    const settingStore = useSettingStore()
    return SHA256(`${name}:${settingStore.deviceId}`).toString()
}

/* ---------------- 加解密工具 ---------------- */

function encrypt(value: string, secretKey: string): string {
    return AES.encrypt(value, secretKey).toString()
}

function decrypt(value: string, secretKey: string): string | null {
    try {
        const result = AES.decrypt(value, secretKey).toString(Utf8)
        return result || null
    } catch (e) {
        console.error('[Storage] 解密失败:', e)
        return null
    }
}

/* ---------------- 通用存储工厂 ---------------- */

export function createStorage(shouldEncrypt: boolean) {
    return {
        getItem(key: string): string | null {
            const value = localStorage.getItem(key)
            if (!value) return null
            if (!shouldEncrypt) return value

            // ✅ 延迟到此时才调用 useSettingStore()，Pinia 已就绪
            const secretKey = getSecretKey()
            return decrypt(value, secretKey)
        },

        setItem(key: string, value: string): void {
            if (!shouldEncrypt) {
                localStorage.setItem(key, value)
                return
            }

            // ✅ 同上
            const secretKey = getSecretKey()
            localStorage.setItem(key, encrypt(value, secretKey))
        },

        removeItem(key: string): void {
            localStorage.removeItem(key)
        },
    }
}