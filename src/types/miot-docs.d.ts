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

    /** 参数分组（param 数组元素）：一个 @param（直接参数 / Object 聚合）一组 */
    export interface MiotDocParamGroup {
        /** 参数名（Object 聚合时为聚合参数名，如 params / options） */
        key: string;
        /** 组标题（业务参数 / 控制选项 / 参数名） */
        title: string;
        /** 组类型（object / number 等） */
        type: string;
        /** 组必填 */
        required: boolean;
        /** 该组字段集合（Object 聚合的子参数在此） */
        fields: MiotDocParam[];
    }

    /** 返回结构（returns 对象） */
    export interface MiotDocReturn {
        /** 原始返回类型串（Promise<MiotResult<HomeList>>） */
        title: string;
        /** 说明（首行逗号后的补充） */
        description: string;
        /** 数据体类型（HomeList） */
        type: string | null;
        /** 是否 MiotResult 包装返回（带 code/result 结构的接口） */
        isMiotResult: boolean;
        /** 数据体字段详情（嵌套对象 children 可下钻） */
        fields: MiotDocTypeField[];
    }

    export interface MiotDocEntry {
        title: string;
        /** 首行逗号后的补充说明 */
        description: string;
        name: string;
        module: string;
        endpoint: string;
        /** 是否走 miotPost / miotPostPage（签名 + 加密的米家请求，返回 MiotResult 包装）；get / post 直连为 false */
        isMiotRequest: boolean;
        /** 端点 / 降级说明等内容 */
        content: string;
        /** 参数分组（每个 @param / 签名参数一组，页面按组渲染多张表） */
        param: MiotDocParamGroup[];
        /** 返回结构（title 原始类型串 / type 数据体类型 / fields 字段树） */
        returns: MiotDocReturn;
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

