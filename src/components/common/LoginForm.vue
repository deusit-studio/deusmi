<template>
    <div class="space-y-4">
        <!-- 图形验证码（人机验证） -->
        <div v-if="captchaNeeded" class="space-y-3">
            <div class="text-sm text-center text-gray-500">请输入图形验证码</div>
            <div class="flex items-center justify-center gap-2">
                <img v-if="captchaImageUrl" :src="captchaImageUrl" alt="图形验证码" title="点击刷新"
                    class="h-10 cursor-pointer rounded" :class="{ 'opacity-40 pointer-events-none': captchaLoading }"
                    @click="handleCaptchaRefresh" />
                <NButton size="small" secondary :loading="captchaLoading" @click="handleCaptchaRefresh">
                    刷新
                </NButton>
            </div>
            <NInput v-model:value="captchaCode" placeholder="请输入图形验证码" size="large" maxlength="6" autofocus
                @keyup.enter="handleCaptchaSubmit" />
            <div class="flex gap-2 justify-center">
                <NButton size="medium" secondary @click="handleCaptchaCancel">
                    取消
                </NButton>
                <NButton type="primary" size="medium" :disabled="!captchaCode.trim()" @click="handleCaptchaSubmit">
                    确认
                </NButton>
            </div>
        </div>

        <!-- OTP 验证码输入区域（验证期间隐藏 Tab） -->
        <div v-else-if="otpNeeded" class="space-y-3">
            <div class="text-sm text-center text-gray-500">
                <template v-if="otpMethod === 'Phone'">
                    已发送短信验证码
                    <span v-if="otpInfo" class="font-medium text-gray-700 ml-1">（{{ otpInfo }}）</span>
                </template>
                <template v-else>
                    已发送邮件验证码
                    <span v-if="otpInfo" class="font-medium text-gray-700 ml-1">（{{ otpInfo }}）</span>
                </template>
            </div>
            <NInput v-model:value="otpCode" placeholder="请输入验证码" size="large" maxlength="6" autofocus
                @keyup.enter="handleOtpSubmit" />
            <div class="flex gap-2 justify-center">
                <NButton size="medium" secondary @click="handleOtpCancel">
                    取消
                </NButton>
                <NButton type="primary" size="medium" :disabled="otpCode.trim().length < 4" @click="handleOtpSubmit">
                    提交验证
                </NButton>
            </div>
        </div>

        <!-- 正常登录区域 -->
        <template v-else>
            <div class="text-xs text-gray-500 text-center">{{ t('login.subtitle') }}</div>

            <div v-if="auth.error && activeTab === 'password'" class="text-xs text-red-500 text-center">{{ auth.error }}
            </div>

            <NTabs v-model:value="activeTab" type="line" justify-content="space-around">
                <!-- 二维码登录 -->
                <NTabPane name="qr" :tab="t('login.mode_qr')">
                    <div class="pt-3 flex flex-col items-center space-y-3">
                        <div tabindex="0" class="w-48 h-48 border rounded relative overflow-hidden bg-gray-100 dark:bg-gray-800" :class="{ 'border-green-400': qrSuccess }">
                            <img v-if="qrImageUrl" :src="qrImageUrl" class="w-full h-full object-contain" :class="{ 'opacity-30': qrError }" alt="QR Code" />

                            <!-- 统一浮层：加载 / 成功 / 错误（含过期）/ 初始描述 -->
                            <div v-if="qrLoading || qrSuccess || qrError || !qrImageUrl" class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 text-center p-4">
                                <template v-if="qrLoading">
                                    <NSpin size="medium" />
                                    <p class="mt-2 text-xs text-gray-300">{{ t('common.loading') }}</p>
                                </template>
                                <template v-else-if="qrSuccess">
                                    <div class="text-5xl mb-2">✅</div>
                                    <p class="text-green-400 font-medium">{{ t('login.success') }}</p>
                                </template>
                                <template v-else-if="qrError">
                                    <div class="text-5xl mb-2">⚠️</div>
                                    <p class="text-white text-sm break-all">{{ qrError }}</p>
                                    <NButton size="small" type="primary" text-color="#ffffff" @click="handleRefreshQr">
                                        {{ t('login.refresh') }}
                                    </NButton>
                                </template>
                                <template v-else>
                                    <div class="text-5xl mb-2">📱</div>
                                    <p class="text-white text-sm">{{ t('login.mode_qr_desc') }}</p>
                                </template>
                            </div>
                        </div>

                        <!-- 支持扫码登录的APP -->
                        <NDivider>支持扫码登录的APP</NDivider>
                        <div class="flex justify-center gap-5">
                            <div class="flex flex-col items-center gap-1">
                                <img src="../../assets/miot/smarthome.svg" alt="米家" class="w-10 h-10" />
                                <span class="text-xs text-gray-400">米家</span>
                            </div>
                            <div class="flex flex-col items-center gap-1">
                                <img src="../../assets/miot/shop.svg" alt="小米商城" class="w-10 h-10" />
                                <span class="text-xs text-gray-400">小米商城</span>
                            </div>
                            <div class="flex flex-col items-center gap-1">
                                <img src="../../assets/miot/scanner.svg" alt="AI扫描" class="w-10 h-10" />
                                <span class="text-xs text-gray-400">AI扫描</span>
                            </div>
                            <div class="flex flex-col items-center gap-1">
                                <img src="../../assets/miot/mico.svg" alt="小米音箱" class="w-10 h-10" />
                                <span class="text-xs text-gray-400">小米音箱</span>
                            </div>
                            <div class="flex flex-col items-center gap-1">
                                <img src="../../assets/miot/micar.svg" alt="小米汽车" class="w-10 h-10" />
                                <span class="text-xs text-gray-400">小米汽车</span>
                            </div>
                        </div>
                    </div>
                </NTabPane>
                <!-- 密码登录 -->
                <NTabPane name="password" :tab="t('login.mode_password')">
                    <div class="space-y-3 pt-3">
                        <NAutoComplete :value="username" :options="accountOptions" :placeholder="t('login.username')"
                            size="large" :get-show="() => true" @update:value="onUsernameInput" />
                        <NInput v-model:value="password" type="password" :placeholder="t('login.password')"
                            show-password-on="click" size="large" @keyup.enter="handlePasswordLogin" />
                        <NCheckbox :checked="remember" @update:checked="handleRememberChange">{{ t('login.remember') }}
                        </NCheckbox>
                        <NInput v-if="remember" ref="remarkInputRef" v-model:value="remark"
                            :placeholder="t('login.remark')" clearable size="large" />
                        <NButton type="primary" block size="large" :loading="auth.loggingIn"
                            :disabled="!username.trim() || !password.trim()" @click="handlePasswordLogin">
                            {{ auth.loggingIn ? t('login.loggingIn') : t('login.login') }}</NButton>
                    </div>
                </NTabPane>
            </NTabs>
        </template>
    </div>
</template>

<script setup lang="ts">
import type { AutoCompleteOption } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import { useAuthStore } from '../../stores/modules/auth';
import { useSettingStore } from '../../stores/modules/setting';
import { renderAccountOption } from '../../utils/account';
import { getQrLoginInfo, setOtpHandler, setCaptchaHandler, QrLoginExpiredError, type CaptchaAction } from '@deusmi/miot';

const { t } = useI18n();
const auth = useAuthStore();
const setting = useSettingStore();
// 复用离散 API（window.$message），无需 NMessageProvider 包裹即可弹提示
const message = window.$message;

const emit = defineEmits<{ (e: 'success'): void; (e: 'dismiss'): void }>();

const activeTab = ref<'qr' | 'password'>('qr');
// 账号来源统一走 setting store 的 accounts（active 为 true 即当前登录账号）
// 调试账号从 .env.development.local 注入（不入仓库），缺省回退
const username = ref(setting.currentAccount?.username ?? import.meta.env.VITE_DEBUG_USERNAME ?? '');
const password = ref(import.meta.env.VITE_DEBUG_PASSWORD ?? '');

// ---- 记住密码 / 备注 ----
const remember = ref(false);
const remark = ref('');
const remarkInputRef = ref<{ focus: () => void } | null>(null);

function handleRememberChange(checked: boolean) {
    remember.value = checked;
    if (checked) nextTick(() => remarkInputRef.value?.focus());
}

// ---- 账号自动补全 ----
const accountOptions = computed<AutoCompleteOption[]>(() => {
    const kw = username.value.trim().toLowerCase();
    return setting.accounts
        .filter((a) => !kw || a.username.toLowerCase().includes(kw) || (a.remark ?? '').toLowerCase().includes(kw))
        .map((a) => ({
            label: a.username,
            value: a.username,
            render: ({ node }) => renderAccountOption(node, a.username, a.remark),
        }));
});

function onUsernameInput(value: string | null) {
    const v = value ?? '';
    username.value = v;
    const acc = setting.accounts.find((a) => a.username === v);
    if (!acc) {
        password.value = '';
        remark.value = '';
        remember.value = false;
        return;
    }
    if (acc.password) password.value = acc.password;
    if (acc.remark) remark.value = acc.remark;
    remember.value = !!acc.password;
}

watch(
    () => setting.currentAccount?.username,
    (newVal) => {
        if (!newVal || newVal === username.value) return;
        username.value = newVal;
        const acc = setting.accounts.find((account) => account.username === newVal);
        password.value = acc?.password || '';
        remark.value = acc?.remark || '';
        remember.value = !!acc?.password;
    },
);

// ---- 两步验证 (OTP) ----
const otpNeeded = ref(false);
const otpMethod = ref<'Phone' | 'Email'>('Phone');
const otpInfo = ref('');
const otpCode = ref('');
let otpResolve: ((code: string | null) => void) | null = null;
let otpReject: ((reason: string) => void) | null = null;

// ---- 图形验证码（人机验证，code 87001） ----
const captchaNeeded = ref(false);
const captchaImageUrl = ref('');
const captchaCode = ref('');
const captchaLoading = ref(false);
let captchaResolve: ((action: CaptchaAction) => void) | null = null;

// ---- QR state ----
const qrLoading = ref(false);
const qrSuccess = ref(false);
const qrError = ref('');
const qrImageUrl = ref('');
// 扫码长轮询的取消控制器：关闭弹窗 / 账号密码登录成功后 abort，结束扫码监控
let qrAbort: AbortController | null = null;

// ---- 注册 OTP 回调（全局单例） ----
// 每次登录前重新注册，避免「组件未挂载 / 被 dismiss 清空 / HMR 重载」等场景下回调丢失
function registerOtpHandler() {
    setOtpHandler(async (method, info) => {
        otpMethod.value = method;
        otpInfo.value = info;
        otpCode.value = '';
        otpNeeded.value = true;

        return new Promise<string | null>((resolve, reject) => {
            otpResolve = resolve;
            otpReject = reject;
        });
    });
}

function handleOtpSubmit() {
    if (otpResolve) {
        const code = otpCode.value.trim();
        if (code.length < 4) return; // 验证码至少 4 位
        otpResolve(code);
        otpResolve = null;
        otpReject = null;
        otpNeeded.value = false;
    }
}

function handleOtpCancel() {
    if (otpReject) {
        otpReject('验证已取消');
        otpResolve = null;
        otpReject = null;
    }
    otpNeeded.value = false;
}

// ---- 注册图形验证码回调（全局单例，登录前注册） ----
function registerCaptchaHandler() {
    setCaptchaHandler(async (imageUrl) => {
        captchaImageUrl.value = imageUrl;
        captchaLoading.value = false;
        captchaCode.value = '';
        captchaNeeded.value = true;
        return new Promise<CaptchaAction>((resolve) => {
            captchaResolve = resolve;
        });
    });
}

function handleCaptchaSubmit() {
    if (captchaResolve) {
        const code = captchaCode.value.trim();
        if (!code) return;
        captchaResolve({ type: 'submit', code });
        captchaResolve = null;
        captchaNeeded.value = false;
    }
}

function handleCaptchaRefresh() {
    if (!captchaResolve || captchaLoading.value) return;
    captchaLoading.value = true;
    const resolve = captchaResolve;
    captchaResolve = null;
    resolve({ type: 'refresh' });
}

function handleCaptchaCancel() {
    if (captchaResolve) {
        captchaResolve({ type: 'cancel' });
        captchaResolve = null;
    }
    captchaNeeded.value = false;
}

async function handlePasswordLogin() {
    if (!username.value.trim() || !password.value.trim()) return;

    // 登录前重新注册 OTP / 图形验证码回调，确保验证时回调一定可用
    registerOtpHandler();
    registerCaptchaHandler();

    try {
        await auth.login('password', {
            username: username.value.trim(),
            password: password.value,
        });
    } catch {
        // 登录失败：具体原因已写入 auth.error，统一弹错误（验证码取消/校验类不弹）
        if (auth.error && !auth.error.includes('验证') && !auth.error.includes('取消')) {
            message.error(auth.error || t('login.failed'));
        }
        return;
    }

    // 账号密码登录成功：取消仍在进行的扫码长轮询
    qrAbort?.abort();
    setting.setActiveAccount(
        username.value.trim(),
        remember.value ? password.value : undefined,
        remember.value ? remark.value.trim() : undefined,
        auth.session ?? undefined,
    );
    message.success(t('login.success'));
    emit('success');
}

// ---- QR 登录流程 ----
async function fetchQrCode() {
    // 先取消上一次仍在进行的长轮询（刷新 / 重新拉取时）
    qrAbort?.abort();
    qrAbort = new AbortController();
    const signal = qrAbort.signal;

    qrLoading.value = true;
    qrError.value = '';
    qrSuccess.value = false;
    qrImageUrl.value = '';

    const info = await getQrLoginInfo().catch((e) => {
        qrError.value = e instanceof Error ? e.message : t('login.failed');
        return null;
    });
    qrLoading.value = false;
    if (!info || signal.aborted) return;

    qrImageUrl.value = info.qr;
    try {
        await auth.login('qr', { lp: info.lp, timeout: (info.timeout - 12) * 1000 }, signal);
    } catch (e) {
        if (signal.aborted) return; // 已被取消（关闭弹窗 / 账号密码登录成功），静默结束
        // 长轮询异常：二维码过期单独文案，其它错误展示具体原因
        qrError.value = e instanceof QrLoginExpiredError ? '二维码过期' : (e instanceof Error ? e.message : t('login.failed'));
        return;
    }
    if (signal.aborted) return;

    setting.setActiveAccount(username.value.trim(), '', '', auth.session ?? undefined);
    qrSuccess.value = true;
    message.success(t('login.success'));
    emit('success');
}

function handleRefreshQr() {
    qrError.value = '';
    qrSuccess.value = false;
    fetchQrCode();
}

// 默认 Tab 即 qr：首次挂载时立即拉取二维码；已有二维码时切换 Tab 不重置、不重新拉取
watch(activeTab, (tab) => {
    if (tab === 'qr' && !qrImageUrl.value) {
        fetchQrCode();
    }
}, { immediate: true });

function handleDismiss() {
    // 取消可能正在进行的 OTP / 图形验证码等待，以及扫码长轮询
    handleOtpCancel();
    setOtpHandler(null);
    handleCaptchaCancel();
    setCaptchaHandler(null);
    qrAbort?.abort();
    emit('dismiss');
}

// 组件卸载（如弹窗被关闭）时兜底清理，避免遗留未决的 OTP Promise / 扫码长轮询
onUnmounted(() => {
    handleOtpCancel();
    setOtpHandler(null);
    handleCaptchaCancel();
    setCaptchaHandler(null);
    qrAbort?.abort();
});
</script>