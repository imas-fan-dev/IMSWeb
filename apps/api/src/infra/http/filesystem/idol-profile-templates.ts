import fs from "node:fs/promises";
import path from "node:path";
import type {
    IdolProfileTemplateFile,
    IdolProfileTemplateStore,
} from "@/ports/idol-profile-templates";

/** 个人介绍静态模板目录（只读）。模板缺失时所有读取返回 null。 */
export class FilesystemIdolProfileTemplates implements IdolProfileTemplateStore {
    private readonly root: string;

    constructor(root: string) {
        this.root = path.resolve(root);
    }

    async read(relativePath: string): Promise<IdolProfileTemplateFile | null> {
        const target = path.resolve(this.root, relativePath);
        const relative = path.relative(this.root, target);
        if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
            return null;
        }
        try {
            const stat = await fs.stat(target);
            if (!stat.isFile()) return null;
            const body = await fs.readFile(target);
            return {
                body: new Uint8Array(body),
                modifiedAt: stat.mtimeMs,
            };
        } catch (error) {
            if (isMissingFile(error)) return null;
            throw error;
        }
    }
}

function isMissingFile(error: unknown): boolean {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    return code === "ENOENT" || code === "ENOTDIR";
}
