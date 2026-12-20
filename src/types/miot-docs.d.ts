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

    export const MIOT_DOCS: MiotDocEntry[];
}

