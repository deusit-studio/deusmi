export interface LicenseInfo {
    level: string;
    expiresAt: string | null;
    owner?: string;
    features?: string[];
}

/** 用户点击"激活"按钮 */
export async function activateLicense(code: string): Promise<LicenseInfo> {
    // TODO: 替换成真实请求
    // return request.post('/license/activate', { code });

    // ---- mock ----
    await new Promise((r) => setTimeout(r, 500));
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
        throw new Error('激活码格式不正确');
    }
    return {
        level: 'pro',
        expiresAt: null,
        owner: 'Demo User',
        features: ['vip:recharge', 'vip:history'],
    };
}

/** 应用启动时校验已存激活码是否仍有效 */
export async function validateLicense(code: string): Promise<LicenseInfo> {
    // TODO: 替换成真实请求
    // return request.post('/license/validate', { code });

    await new Promise((r) => setTimeout(r, 300));
    if (code === 'EXPIRED-CODE-XXXX') {
        throw new Error('授权已过期');
    }
    return {
        level: 'pro',
        expiresAt: null,
        owner: 'Demo User',
    };
}