<template>
    <NModal v-model:show="show" preset="card" :title="t('settings.accountManager')" style="width: 900px">
        <div v-if="setting.accounts.length === 0" class="py-6 text-center text-sm text-gray-400">
            {{ t('settings.noAccounts') }}
        </div>

        <template v-else>
            <NDataTable
                :columns="columns"
                :data="pagedAccounts"
                :row-key="rowKey"
                size="small"
                :bordered="false"
            />

            <!-- 底部：左侧账号数量统计，右侧翻页 -->
            <div class="mt-3 flex items-center justify-between">
                <span class="text-sm text-gray-500">{{ t('settings.accountTotal', { count: setting.accounts.length }) }}</span>
                <NPagination
                    v-model:page="page"
                    v-model:page-size="pageSize"
                    :item-count="setting.accounts.length"
                    :page-sizes="[5, 10, 20]"
                    show-size-picker
                />
            </div>
        </template>
    </NModal>
</template>

<script setup lang="ts">
import { computed, h, reactive, ref, watch } from 'vue';
import { NButton, NTag, NPopconfirm, type DataTableColumns } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import { useAuthStore } from '../../stores/modules/auth';
import { useSettingStore, type AccountInfo } from '../../stores/modules/setting';
import { useLogin } from '../../composables/useLogin';
import { mask } from '@/utils/tools';

const show = defineModel<boolean>('show', { default: false });

const { t } = useI18n();
const auth = useAuthStore();
const setting = useSettingStore();
const { open: openLogin } = useLogin();

// 哪些账号的密码当前处于明文显示
const revealed = reactive<Record<string, boolean>>({});

// 分页状态
const page = ref(1);
const pageSize = ref(10);

const rowKey = (row: AccountInfo) => row.username;

/** 当前页的账号（前端分页） */
const pagedAccounts = computed(() => {
    const start = (page.value - 1) * pageSize.value;
    return setting.accounts.slice(start, start + pageSize.value);
});

// 账号数量 / 每页条数变化后，若当前页越界则回落到最后一页
watch([pageSize, () => setting.accounts.length], () => {
    const maxPage = Math.max(1, Math.ceil(setting.accounts.length / pageSize.value));
    if (page.value > maxPage) page.value = maxPage;
});

/** 登录类型：优先取 session.mode，其次按是否保存密码推断 */
function accountType(acc: AccountInfo): string {
    if (acc.session?.mode === 'qr') return t('settings.typeQr');
    if (acc.session?.mode === 'password') return t('settings.typePassword');
    if (acc.password) return t('settings.typePassword');
    return '—';
}

/** 一键切换：会话有效则直接切换（免登录），否则切到该账号并弹出登录 */
async function handleSwitch(acc: AccountInfo) {
    if (acc.session && !auth.isSessionExpired(acc.session)) {
        setting.switchAccount(acc.username);
        auth.adoptSession(acc.session);
        window.$message.success(t('login.success'));
    } else {
        // 需要重新登录：先切到该账号（登录表单据此预填），再打开登录
        setting.switchAccount(acc.username);
        openLogin();
    }
    show.value = false;
}

/** 删除账号；若删除的是当前登录账号，同步鉴权状态（有可用会话则采纳，否则登出） */
function handleDelete(acc: AccountInfo) {
    const wasActive = acc.active;
    setting.removeAccount(acc.username);
    if (wasActive) {
        const cur = setting.currentAccount;
        if (cur?.session && !auth.isSessionExpired(cur.session)) {
            auth.adoptSession(cur.session);
        } else {
            auth.logout();
        }
    }
    window.$message.success(t('settings.deleteSuccess'));
}

const columns = computed<DataTableColumns<AccountInfo>>(() => [
    {
        title: t('settings.colAccount'),
        key: 'account',
        width: 160,
        render: (row) =>
            h('div', { class: 'flex items-center gap-1.5 min-w-0' }, [
                h('span', { class: 'truncate' }, mask(row.username, 3, 4)),
                row.active
                    ? h(NTag, { size: 'small', type: 'info', bordered: false }, () => t('settings.current'))
                    : null,
            ]),
    },
    {
        title: t('settings.colPassword'),
        key: 'password',
        width: 200,
        render: (row) =>
            h('div', { class: 'flex items-center gap-1 min-w-0' }, [
                h(
                    'span',
                    { class: 'font-mono truncate' },
                    row.password ? (revealed[row.username] ? row.password : '••••••') : '—',
                ),
                row.password
                    ? h(
                          NButton,
                          {
                              text: true,
                              size: 'tiny',
                              onClick: () => {
                                  revealed[row.username] = !revealed[row.username];
                              },
                          },
                          () => (revealed[row.username] ? t('settings.hidePassword') : t('settings.showPassword')),
                      )
                    : null,
            ]),
    },
    {
        title: t('settings.colType'),
        key: 'type',
        width: 100,
        render: (row) => h('span', { class: 'text-gray-500' }, accountType(row)),
    },
    {
        title: t('settings.colRemark'),
        key: 'remark',
        width: 200,
        render: (row) => h('span', { class: 'text-gray-500' }, row.remark || '—'),
    },
    {
        title: t('settings.colActions'),
        key: 'actions',
        width: 150,
        render: (row) =>
            h('div', { class: 'flex items-center justify-end gap-1' }, [
                h(
                    NButton,
                    { size: 'tiny', secondary: true, disabled: row.active, onClick: () => handleSwitch(row) },
                    () => t('settings.switch'),
                ),
                h(NPopconfirm, { onPositiveClick: () => handleDelete(row) }, {
                    trigger: () =>
                        h(NButton, { size: 'tiny', secondary: true, type: 'error' }, () => t('settings.delete')),
                    default: () => t('settings.deleteConfirm'),
                }),
            ]),
    },
]);
</script>
