/**
 * 通用脱敏：保留前 start 位 + 中间掩码 + 保留后 end 位
 */
export function mask(str: string | number, start = 1, end = 1, char = '*'): string {
    const s = String(str ?? '').trim();
    if (!s) return '';
    if (s.length <= start + end) return char.repeat(s.length);
    return s.slice(0, start) + char.repeat(s.length - start - end) + (end ? s.slice(-end) : '');
}

/** 取当前设备位置（浏览器 Geolocation；不可用/被拒/超时均返回 null） */
export function currentPosition(): Promise<{ lat: number; lng: number } | null> {
    return new Promise((resolve) => {
        try {
            if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return resolve(null);
            const timer = setTimeout(() => resolve(null), 5000);
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    clearTimeout(timer);
                    resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                }, () => {
                    clearTimeout(timer);
                    resolve(null);
                }, { timeout: 4000, maximumAge: 600000 },
            );
        } catch {
            resolve(null);
        }
    });
}

/** 两点间大圆距离（公里） */
export function getDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const rad = (x: number) => (x * Math.PI) / 180;
    const dLat = rad(lat2 - lat1);
    const dLng = rad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6378137 * Math.asin(Math.sqrt(a));
}

/**
 * 复制文本到剪贴板
 * @param text 要复制的文本
 * @param successMessage 复制成功时的提示信息，默认为"复制成功"
 * @param failMessage 复制失败时的提示信息，默认为"复制失败，请手动复制"
 */
export const copyText = async (
    text: string,
    successMessage: string = "复制成功",
    failMessage: string = "复制失败，请手动复制"
): Promise<boolean> => {
    try {
        // 现代浏览器 Clipboard API
        if (navigator.clipboard) {
            await navigator.clipboard.writeText(text);
            window.$message.success(successMessage);
            return true;
        }

        // 兼容旧浏览器的实现
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed"; // 避免滚动到底部
        document.body.appendChild(textarea);
        textarea.select();

        const result = document.execCommand("copy");
        document.body.removeChild(textarea);

        if (result) {
            window.$message.success(successMessage);
            return true;
        } else {
            throw new Error("execCommand failed");
        }
    } catch (err) {
        console.error("复制失败:", err);
        window.$message.error(failMessage);
        return false;
    }
};

export default {
    mask,
    currentPosition,
    getDistance,
    copyText,
};