import type { KomaSeries } from '@imsweb/contracts/koma';
import {
    emptyKomaDocument,
    parseKomaDocument,
    serializeKomaDocument,
    type KomaDocument,
} from '@/domains/content/koma/data';
import type { ObjectStorage } from '@/ports/object-storage';
import { komaObjectKey } from '@/utils/storage/business-object-keys';

const CONTENT_TYPE = 'application/json; charset=utf-8';
const MAX_ATTEMPTS = 6;

async function readSnapshot(storage: ObjectStorage, series: KomaSeries) {
    const object = await storage.get(komaObjectKey(series));
    return object
        ? { document: parseKomaDocument(object.body), etag: object.etag }
        : { document: emptyKomaDocument(), etag: null };
}

export async function readKomaDocument(
    storage: ObjectStorage,
    series: KomaSeries,
): Promise<KomaDocument> {
    return (await readSnapshot(storage, series)).document;
}

/** 改一话：别人刚好同时保存时，重新读最新的目录再改一次，不覆盖对方的改动。 */
export async function updateKomaDocument<T>(
    storage: ObjectStorage,
    series: KomaSeries,
    change: (document: KomaDocument, now: string) => T,
): Promise<T> {
    if (!storage.putIfUnchanged) {
        throw new Error('Atomic koma storage unavailable');
    }
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const { document, etag } = await readSnapshot(storage, series);
        const now = new Date().toISOString();
        const result = change(document, now);
        document.updatedAt = now;
        const stored = await storage.putIfUnchanged(
            komaObjectKey(series),
            etag,
            serializeKomaDocument(document),
            { contentType: CONTENT_TYPE, protectedAccess: true },
        );
        if (stored) return result;
    }
    throw Object.assign(new Error('同时保存的人太多，请再试一次'), {
        status: 409,
    });
}
