import type {
    AdminKomaComic,
    AdminKomaOverlay,
    AdminKomaTranslation,
    KomaOverlay,
    KomaSeries,
} from '@imsweb/contracts/koma';
import { publicUploadsPath } from '@imsweb/contracts/paths';

type Stored<T> = Omit<T, 'image' | 'thumb'> & { file: string };
export type StoredKomaTranslation = Stored<AdminKomaTranslation>;
export type StoredKomaComic = Stored<AdminKomaComic>;

/** 对象存储里的一份企划目录。图片只记文件名，地址在读取时拼。 */
export interface KomaDocument {
    version: 1;
    updatedAt: string | null;
    translations: StoredKomaTranslation[];
    comics: StoredKomaComic[];
    withdrawn: string[];
}

const ADDED_PREFIX = 'new_';

/** 后台新增的四格由类型和话数决定编号，同一话再传一次就是更新。 */
export function addedKomaId(kind: string, number: number): string {
    return `${ADDED_PREFIX}${kind}_${number}`;
}

export function isAddedKomaId(id: string): boolean {
    return id.startsWith(ADDED_PREFIX);
}

export function emptyKomaDocument(): KomaDocument {
    return {
        version: 1,
        updatedAt: null,
        translations: [],
        comics: [],
        withdrawn: [],
    };
}

export function parseKomaDocument(body: Uint8Array): KomaDocument {
    const value = JSON.parse(new TextDecoder().decode(body)) as KomaDocument;
    if (
        value?.version !== 1 ||
        ![value.translations, value.comics, value.withdrawn].every(
            Array.isArray,
        )
    ) {
        throw new Error('Invalid koma document');
    }
    return value;
}

export function serializeKomaDocument(document: KomaDocument): Uint8Array {
    return new TextEncoder().encode(JSON.stringify(document));
}

export function adminKomaEntry<T extends { file: string }>(
    entry: T,
): Omit<T, 'file'> & { image: string; thumb: string } {
    const { file, ...rest } = entry;
    return {
        ...rest,
        image: publicUploadsPath(`/koma/${file}`),
        thumb: publicUploadsPath(`/koma/thumb/${file}`),
    };
}

function publicKomaEntry<
    T extends { file: string; sourceHash: string; updatedAt: string },
>(entry: T) {
    const { sourceHash, updatedAt, ...rest } = entry;
    return adminKomaEntry(rest);
}

export function adminKomaOverlay(
    series: KomaSeries,
    document: KomaDocument,
): AdminKomaOverlay {
    return {
        series,
        updatedAt: document.updatedAt,
        translations: document.translations.map(adminKomaEntry),
        comics: document.comics.map(adminKomaEntry),
        withdrawn: document.withdrawn,
    };
}

export function publicKomaOverlay(
    series: KomaSeries,
    document: KomaDocument,
): KomaOverlay {
    return {
        series,
        updatedAt: document.updatedAt,
        translations: document.translations.map(publicKomaEntry),
        comics: document.comics.map(publicKomaEntry),
        withdrawn: document.withdrawn,
    };
}
