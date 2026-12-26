export interface IdolProfileTemplateFile {
    body: Uint8Array;
    /** 文件修改时间（毫秒），用于条件请求；无法获取时为 null。 */
    modifiedAt: number | null;
}

/**
 * 个人介绍静态模板（9 家页面的 HTML / CSS / JS / SVG 与 web/common）的只读端口。
 * 只接受相对于模板根目录的安全路径；调用方负责后缀白名单。
 */
export interface IdolProfileTemplateStore {
    read(relativePath: string): Promise<IdolProfileTemplateFile | null>;
}

export interface IdolProfileTemplateServices {
    idolProfileTemplates: IdolProfileTemplateStore;
}
