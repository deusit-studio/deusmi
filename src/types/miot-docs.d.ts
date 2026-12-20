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
        children: MiotDocTypeField[];
    }

    export interface MiotDocEntry {
        title: string;
        name: string;
        module: string;
        endpoint: string;
        description: string;
        params: MiotDocParam[];
        returns: string;
        returnsType: string | null;
        returnsDesc: string;
        returnsFields: MiotDocTypeField[];
    }

    /** 两级文档：文件名(module) → 该文件的方法数组 */
    export const MIOT_DOCS: Record<string, MiotDocEntry[]>;
}

