declare module 'virtual:miot-docs' {
    export interface MiotDocParam {
        name: string;
        type: string;
        required: boolean;
        default: string | null;
        desc: string;
    }

    export interface MiotDocTypeField {
        name: string;
        type: string;
        desc: string;
        /** 伪字段：标量返回时合成的占位字段（UI 用 tag 区分） */
        pseudo?: boolean;
        /** 注释里的默认值（约定：`@default x` 或 `(默认 x)` 半角括号式） */
        default?: string | null;
        /** 枚举字面量成员（类型别名展开后的数组，UI 可用它生成多选框） */
        enumValues?: string[];
        children: MiotDocTypeField[];
    }

    export interface MiotDocEntry {
        title: string;
        /** 首行逗号后的补充说明 */
        description: string;
        name: string;
        module: string;
        endpoint: string;
        /** 端点 / 降级说明等内容 */
        content: string;
        params: MiotDocParam[];
        returns: string;
        returnsType: string | null;
        returnsDesc: string;
        returnsFields: MiotDocTypeField[];
    }

    /** 文件级模块文档（一个 client 文件 → 一个条目） */
    export interface MiotDocModule {
        /** 模块中文名（文件头注释首行逗号前） */
        title: string;
        /** 首行逗号后的补充说明 */
        description: string;
        /** 文件头注释其余内容（端点清单等） */
        content: string;
        /** 文件名（去扩展名，如 homeroom） */
        fileName: string;
        /** 文件绝对路径 */
        filePath: string;
        /** 该文件的方法集合 */
        modules: MiotDocEntry[];
    }

    /** 文件名键表：MIOT_DOCS[fileName] 直接取模块（展示顺序由视图层按 MODULE_ORDER 负责） */
    export const MIOT_DOCS: Record<string, MiotDocModule>;
}

