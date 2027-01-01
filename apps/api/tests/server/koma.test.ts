import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { test } from 'vitest';
import {
    adminKomaComicSaveSchema,
    adminKomaDeleteSchema,
    adminKomaOverlaySchema,
    adminKomaTranslationSaveSchema,
    komaErrorResponseSchema,
    komaOverlaySchema,
} from '@imsweb/contracts/koma';
import { createHonoApp } from '@/app';
import { StreamingUploadParser } from '@/infra/http/busboy/upload-parser';
import { SharpImageProcessor } from '@/infra/media/sharp/image-processor';
import type {
    ListedObject,
    ObjectStorage,
    PutObjectOptions,
    StoredObject,
} from '@/ports/object-storage';
import type { AuditLogInput } from '@/ports/repositories';
import type { RuntimeServices } from '@/ports/runtime-services';
import { assertContractJson } from '../contracts/contract-json';

class MemoryStorage implements ObjectStorage {
    readonly objects = new Map<string, StoredObject>();
    private revision = 0;

    async get(key: string) {
        return this.objects.get(key) ?? null;
    }
    async put(key: string, body: Uint8Array, options: PutObjectOptions = {}) {
        this.revision += 1;
        const object = {
            body: Uint8Array.from(body),
            size: body.byteLength,
            contentType: options.contentType || 'application/octet-stream',
            etag: `"revision-${this.revision}"`,
        };
        this.objects.set(key, object);
        return object;
    }
    async putIfUnchanged(
        key: string,
        expectedEtag: string | null,
        body: Uint8Array,
        options: PutObjectOptions = {},
    ) {
        if ((this.objects.get(key)?.etag ?? null) !== expectedEtag) return null;
        return this.put(key, body, options);
    }
    async delete(key: string) {
        this.objects.delete(key);
    }
    async exists(key: string) {
        return this.objects.has(key);
    }
    async copy() {
        throw new Error('unused');
    }
    async move() {
        throw new Error('unused');
    }
    async list(prefix: string): Promise<ListedObject[]> {
        return [...this.objects]
            .filter(([key]) => key.startsWith(prefix))
            .map(([key, { size, etag }]) => ({ key, size, etag }));
    }
    async deletePrefix() {
        throw new Error('unused');
    }
    images() {
        return [...this.objects.keys()].filter((key) => key.endsWith('.webp'));
    }
}

function fixture(dept = 'op', overrides: Partial<RuntimeServices> = {}) {
    const storage = new MemoryStorage();
    const audit: AuditLogInput[] = [];
    const services: RuntimeServices = {
        storage,
        uploads: new StreamingUploadParser(),
        images: new SharpImageProcessor(),
        audit: {
            async insertAuditLog(input) {
                audit.push(input);
            },
            async listRecentAuditLogs() {
                return [];
            },
        },
        backofficeTokens: {
            async sign() {
                return 'koma-token';
            },
            async verify() {
                return {
                    id: 1,
                    username: 'koma-editor',
                    producername: 'Koma Producer',
                    dept,
                    csrfSecret: 'koma-csrf',
                };
            },
        },
        ...overrides,
    };
    const app = createHonoApp(() => services);
    const request = (path: string, init?: RequestInit) =>
        app.request(`http://ims.test${path}`, init);
    return { request, audit, storage };
}

const headers = { Authorization: 'Bearer koma-token' };

/** 上半截红、下半截蓝的长条，用来看有没有被裁、小图取的是哪一块。 */
function strip(width = 1280, height = 4026): Promise<Buffer> {
    const half = Math.floor(height / 2);
    return sharp({
        create: { width, height, channels: 3, background: '#ff0000' },
    })
        .composite([
            {
                input: {
                    create: {
                        width,
                        height: height - half,
                        channels: 3,
                        background: '#0000ff',
                    },
                },
                top: half,
                left: 0,
            },
        ])
        .png()
        .toBuffer();
}

function form(
    metadata: unknown,
    image?: { body: Uint8Array; name?: string; type?: string },
    extraFields?: Record<string, string>,
): FormData {
    const data = new FormData();
    data.append('metadata', JSON.stringify(metadata));
    for (const [key, value] of Object.entries(extraFields ?? {})) {
        data.append(key, value);
    }
    if (image) {
        data.append(
            'image',
            new File([Uint8Array.from(image.body)], image.name ?? '841.png', {
                type: image.type ?? 'image/png',
            }),
        );
    }
    return data;
}

const TRANSLATION = '/api/admin/koma/ml/translations/00841';

test('koma translation upload keeps the whole strip, serves it and replaces the old files', async () => {
    const f = fixture('editor');
    const empty = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.deepEqual(empty, {
        series: 'ml',
        updatedAt: null,
        translations: [],
        comics: [],
        withdrawn: [],
    });

    const source = await strip();
    const saved = await assertContractJson(
        await f.request(TRANSLATION, {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: ' 因为亚里沙也……. ' },
                { body: source },
            ),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    const { translation } = saved;
    assert.equal(translation.title, '因为亚里沙也…….');
    assert.deepEqual([translation.width, translation.height], [1000, 3145]);
    assert.equal(
        translation.sourceHash,
        createHash('sha256').update(source).digest('hex'),
    );

    const image = await f.request(translation.image);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('Content-Type'), 'image/webp');
    const page = sharp(Buffer.from(await image.arrayBuffer()));
    const { width, height } = await page.metadata();
    assert.deepEqual([width, height], [1000, 3145]);
    const last = await page
        .extract({ left: 500, top: 3140, width: 1, height: 1 })
        .raw()
        .toBuffer();
    assert.ok(last[2]! > 200 && last[0]! < 60, 'bottom of the strip is kept');

    const thumb = await f.request(translation.thumb);
    const small = sharp(Buffer.from(await thumb.arrayBuffer()));
    const thumbInfo = await small.metadata();
    assert.deepEqual([thumbInfo.width, thumbInfo.height], [480, 355]);
    const { dominant } = await small.stats();
    assert.ok(dominant.r > 200 && dominant.b < 60, 'thumbnail is panel one');

    const open = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.equal(open.translations.length, 1);
    assert.equal('sourceHash' in open.translations[0]!, false);

    const renamed = await assertContractJson(
        await f.request(TRANSLATION, {
            method: 'PUT',
            headers,
            body: form({ kind: '4koma', title: '新标题' }),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    assert.equal(renamed.translation.title, '新标题');
    assert.equal(renamed.translation.image, translation.image);

    const replaced = await assertContractJson(
        await f.request(TRANSLATION, {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: '新标题' },
                { body: await strip(640, 2013) },
            ),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    assert.deepEqual(
        [replaced.translation.width, replaced.translation.height],
        [640, 2013],
    );
    assert.notEqual(replaced.translation.image, translation.image);
    assert.equal(f.storage.images().length, 2);
    assert.equal((await f.request(translation.image)).status, 404);
    assert.deepEqual(
        f.audit.map((entry) => entry.action),
        ['更新四格译文', '更新四格译文', '更新四格译文'],
    );
});

test('koma withdrawal hides a built-in translation until it is uploaded again', async () => {
    const f = fixture();
    await assertContractJson(
        await f.request(TRANSLATION, { method: 'DELETE', headers }),
        200,
        adminKomaDeleteSchema,
    );
    await f.request(TRANSLATION, { method: 'DELETE', headers });
    const hidden = await assertContractJson(
        await f.request('/api/admin/koma/ml', { headers }),
        200,
        adminKomaOverlaySchema,
    );
    assert.deepEqual(hidden.withdrawn, ['00841']);
    assert.equal(
        (
            await f.request(TRANSLATION, {
                method: 'PUT',
                headers,
                body: form(
                    { kind: '4koma', title: '' },
                    { body: await strip(640, 2013) },
                ),
            })
        ).status,
        200,
    );
    const shown = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.deepEqual(shown.withdrawn, []);
    assert.equal(shown.translations.length, 1);
});

test('koma comics can be added, edited, translated and removed', async () => {
    const f = fixture();
    const path = '/api/admin/koma/gk/comics/4koma/187';
    const metadata = {
        title: '新しい話',
        cast: ['saki', 'kotone', 'saki'],
        date: '2026-12-23',
    };
    const missing = await assertContractJson(
        await f.request(path, { method: 'PUT', headers, body: form(metadata) }),
        400,
        komaErrorResponseSchema,
    );
    assert.equal(missing.error, '新增四格要选一张图');
    const added = await assertContractJson(
        await f.request(path, {
            method: 'PUT',
            headers,
            body: form(metadata, { body: await strip(680, 1908) }),
        }),
        200,
        adminKomaComicSaveSchema,
    );
    assert.equal(added.comic.id, 'new_4koma_187');
    assert.equal(added.comic.number, 187);
    assert.deepEqual(added.comic.cast, ['saki', 'kotone']);

    const edited = await assertContractJson(
        await f.request(path, {
            method: 'PUT',
            headers,
            body: form({ ...metadata, title: '改过的标题', date: '2026-12' }),
        }),
        200,
        adminKomaComicSaveSchema,
    );
    assert.equal(edited.comic.image, added.comic.image);

    const translate = async () =>
        f.request('/api/admin/koma/gk/translations/new_4koma_187', {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: '新的一话' },
                { body: await strip(680, 1908) },
            ),
        });
    assert.equal((await translate()).status, 200);
    assert.equal(f.storage.images().length, 4);

    assert.equal(
        (await f.request(path, { method: 'DELETE', headers })).status,
        200,
    );
    const left = await assertContractJson(
        await f.request('/api/koma/gk'),
        200,
        komaOverlaySchema,
    );
    assert.deepEqual([left.comics, left.translations], [[], []]);
    assert.deepEqual(f.storage.images(), []);
    assert.equal((await translate()).status, 400);
    assert.deepEqual(f.storage.images(), []);
});

test('koma simultaneous saves never lose each other', async () => {
    const f = fixture();
    const image = await strip(320, 1006);
    const ids = ['00001', '00002', '00003', '00004'];
    const statuses = await Promise.all(
        ids.map(async (id) =>
            (
                await f.request(`/api/admin/koma/ml/translations/${id}`, {
                    method: 'PUT',
                    headers,
                    body: form({ kind: '4koma', title: id }, { body: image }),
                })
            ).status,
        ),
    );
    assert.deepEqual(statuses, [200, 200, 200, 200]);
    const { translations } = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.deepEqual(translations.map((entry) => entry.id).sort(), ids);
});

test('koma writes need an editor account and CSRF, and reject bad input', async () => {
    const image = { body: await strip(320, 1006) };
    const good = () => form({ kind: '4koma', title: '标题' }, image);
    const put = (
        f: ReturnType<typeof fixture>,
        path: string,
        body: FormData,
        extra: Record<string, string> = headers,
    ) => f.request(path, { method: 'PUT', headers: extra, body });

    assert.equal((await put(fixture(), TRANSLATION, good(), {})).status, 401);
    assert.equal((await put(fixture('news'), TRANSLATION, good())).status, 403);
    const cookies = {
        Cookie: 'ims_admin_access=koma-token; ims_admin_csrf=koma-csrf',
    };
    assert.equal(
        (await put(fixture(), TRANSLATION, good(), cookies)).status,
        403,
    );
    assert.equal(
        (
            await put(fixture(), TRANSLATION, good(), {
                ...cookies,
                'X-CSRFToken': 'koma-csrf',
            })
        ).status,
        200,
    );

    const f = fixture();
    const admin = '/api/admin/koma';
    const comic = { title: '', cast: [], date: '' };
    const cases: Array<[string, FormData, string]> = [
        [`${admin}/765/translations/00841`, good(), 'unknown series'],
        [`${admin}/ml/translations/a.b`, good(), 'unsafe id'],
        [TRANSLATION, form({ kind: 'wide', title: '' }, image), 'wrong kind'],
        [TRANSLATION, form({ kind: '4koma' }, image), 'missing title'],
        [TRANSLATION, form({ kind: '4koma', title: '' }), 'no picture yet'],
        [
            TRANSLATION,
            form({ kind: '4koma', title: '' }, { body: Buffer.from('x') }),
            'not a picture',
        ],
        [
            TRANSLATION,
            form(
                { kind: '4koma', title: '' },
                { ...image, name: 'a.svg', type: 'image/svg+xml' },
            ),
            'unsupported format',
        ],
        [`${admin}/ml/comics/4koma/x1`, form(comic, image), 'bad number'],
        [
            `${admin}/ml/comics/4koma/1100`,
            form({ ...comic, date: '2026/12' }, image),
            'bad date',
        ],
        [
            `${admin}/ml/comics/4koma/1101`,
            form({ ...comic, date: '2026-02-31' }, image),
            'impossible feb 31',
        ],
        [
            `${admin}/ml/comics/4koma/1102`,
            form({ ...comic, date: '2026-04-31' }, image),
            'impossible apr 31',
        ],
        [
            `${admin}/ml/comics/4koma/1103`,
            form({ ...comic, date: '2025-02-29' }, image),
            'non-leap feb 29',
        ],
        [
            `${admin}/ml/comics/4koma/1104`,
            form(comic, image, { mode: 'invalid' }),
            'bad mode',
        ],
    ];
    for (const [path, body, label] of cases) {
        assert.equal((await put(f, path, body)).status, 400, label);
    }
    assert.equal(f.storage.objects.size, 0);
    assert.equal(f.audit.length, 0);
    assert.equal((await f.request('/api/koma/765')).status, 400);
    assert.equal((await f.request('/uploads/koma/none.webp')).status, 404);
});

test('koma cleans up the uploaded files when the catalog cannot be saved', async () => {
    const f = fixture();
    f.storage.putIfUnchanged = async () => null;
    const failed = await f.request(TRANSLATION, {
        method: 'PUT',
        headers,
        body: form(
            { kind: '4koma', title: '' },
            { body: await strip(320, 1006) },
        ),
    });
    assert.equal(failed.status, 409);
    assert.equal(f.storage.objects.size, 0);
});

test('deleting a superseded added comic migrates its translation to the static target without losing images', async () => {
    const f = fixture();
    const comicPath = '/api/admin/koma/ml/comics/4koma/841';
    const added = await assertContractJson(
        await f.request(comicPath, {
            method: 'PUT',
            headers,
            body: form(
                { title: '原题', cast: [], date: '2024-02-29' },
                { body: await strip(640, 2013) },
                { mode: 'create' },
            ),
        }),
        200,
        adminKomaComicSaveSchema,
    );
    const translated = await assertContractJson(
        await f.request('/api/admin/koma/ml/translations/new_4koma_841', {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: '中文标题' },
                { body: await strip(640, 2013) },
            ),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    // 非法迁移目标（指向另一个 new_ 编号或非法字符）必须被拒绝且不删除数据
    assert.equal(
        (
            await f.request(comicPath, {
                method: 'DELETE',
                headers: {
                    ...headers,
                    'X-Koma-Migrate-Translation-To': 'new_4koma_999',
                },
            })
        ).status,
        400,
    );
    assert.equal(
        (
            await f.request(comicPath, {
                method: 'DELETE',
                headers: {
                    ...headers,
                    'X-Koma-Migrate-Translation-To': '../evil',
                },
            })
        ).status,
        400,
    );

    // 合法迁移：删除新增条，把译文原子迁移到 00841 并保留译文图片
    await assertContractJson(
        await f.request(comicPath, {
            method: 'DELETE',
            headers: {
                ...headers,
                'X-Koma-Migrate-Translation-To': '00841',
            },
        }),
        200,
        adminKomaDeleteSchema,
    );
    const overlay = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.deepEqual(overlay.comics, []);
    assert.deepEqual(overlay.withdrawn, []);
    assert.equal(overlay.translations.length, 1);
    assert.equal(overlay.translations[0]!.id, '00841');
    assert.equal(overlay.translations[0]!.title, '中文标题');
    assert.equal(overlay.translations[0]!.image, translated.translation.image);
    // 原新增漫画图被清理，但迁移后的译文图及缩略图均完好保留
    assert.equal((await f.request(added.comic.image)).status, 404);
    assert.equal((await f.request(translated.translation.image)).status, 200);
    assert.equal((await f.request(translated.translation.thumb)).status, 200);
    assert.equal(f.storage.images().length, 2);
});

test('deleting a superseded comic never republishes a withdrawn target translation', async () => {
    const f = fixture();
    const comicPath = '/api/admin/koma/ml/comics/4koma/841';
    const image = { body: await strip(640, 2013) };
    for (const [path, body] of [
        [comicPath, form({ title: '', cast: [], date: '' }, image)],
        [
            '/api/admin/koma/ml/translations/new_4koma_841',
            form({ kind: '4koma', title: '已下架的译文' }, image),
        ],
    ] as const) {
        assert.equal(
            (await f.request(path, { method: 'PUT', headers, body })).status,
            200,
        );
    }
    assert.equal(
        (await f.request(TRANSLATION, { method: 'DELETE', headers })).status,
        200,
    );
    assert.equal(
        (
            await f.request(comicPath, {
                method: 'DELETE',
                headers: {
                    ...headers,
                    'X-Koma-Migrate-Translation-To': '00841',
                },
            })
        ).status,
        200,
    );
    const overlay = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.deepEqual(overlay.withdrawn, ['00841']);
    assert.deepEqual(overlay.translations, []);
    assert.equal(f.storage.images().length, 0);
});

test('deleting a superseded comic does not overwrite an existing target translation', async () => {
    const f = fixture();
    const target = await assertContractJson(
        await f.request(TRANSLATION, {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: '目标现行译文' },
                { body: await strip(640, 2013) },
            ),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    const comicPath = '/api/admin/koma/ml/comics/4koma/841';
    await assertContractJson(
        await f.request(comicPath, {
            method: 'PUT',
            headers,
            body: form(
                { title: '原题', cast: [], date: '' },
                { body: await strip(640, 2013) },
                { mode: 'create' },
            ),
        }),
        200,
        adminKomaComicSaveSchema,
    );
    const oldTrans = await assertContractJson(
        await f.request('/api/admin/koma/ml/translations/new_4koma_841', {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: '旧冗余译文' },
                { body: await strip(640, 2013) },
            ),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    await assertContractJson(
        await f.request(comicPath, {
            method: 'DELETE',
            headers: {
                ...headers,
                'X-Koma-Migrate-Translation-To': '00841',
            },
        }),
        200,
        adminKomaDeleteSchema,
    );
    const overlay = await assertContractJson(
        await f.request('/api/koma/ml'),
        200,
        komaOverlaySchema,
    );
    assert.equal(overlay.translations.length, 1);
    assert.equal(overlay.translations[0]!.id, '00841');
    assert.equal(overlay.translations[0]!.title, '目标现行译文');
    assert.equal(overlay.translations[0]!.image, target.translation.image);
    assert.equal((await f.request(oldTrans.translation.image)).status, 404);
    assert.equal((await f.request(target.translation.image)).status, 200);
});

test('koma create mode prevents overwriting an existing comic and rejects missing update target', async () => {
    const f = fixture();
    const comicPath = '/api/admin/koma/gk/comics/4koma/200';
    const image = { body: await strip(680, 1908) };
    const metadata = { title: '第一版', cast: [], date: '2026-12-23' };

    assert.equal(
        (
            await f.request(comicPath, {
                method: 'PUT',
                headers,
                body: form(metadata, image, { mode: 'update' }),
            })
        ).status,
        404,
    );
    assert.equal(f.storage.images().length, 0);

    await assertContractJson(
        await f.request(comicPath, {
            method: 'PUT',
            headers,
            body: form(metadata, image, { mode: 'create' }),
        }),
        200,
        adminKomaComicSaveSchema,
    );

    const conflict = await assertContractJson(
        await f.request(comicPath, {
            method: 'PUT',
            headers,
            body: form({ ...metadata, title: '并发覆盖' }, image, {
                mode: 'create',
            }),
        }),
        409,
        komaErrorResponseSchema,
    );
    assert.match(conflict.error, /已经有了/);
    assert.equal(f.storage.images().length, 2);
});

test('koma skips image transcoding for deleted added comic and handles tiny images safely', async () => {
    let rendered = 0;
    const processor = new SharpImageProcessor();
    const trackedImages = {
        validate: processor.validate.bind(processor),
        toWebp: processor.toWebp.bind(processor),
        thumbnailPng: processor.thumbnailPng.bind(processor),
        resizeJpeg: processor.resizeJpeg.bind(processor),
        renderWebp: async (
            ...args: Parameters<SharpImageProcessor['renderWebp']>
        ) => {
            rendered += 1;
            return processor.renderWebp(...args);
        },
    };
    const f = fixture('op', { images: trackedImages });
    const rejected = await assertContractJson(
        await f.request('/api/admin/koma/gk/translations/new_4koma_999', {
            method: 'PUT',
            headers,
            body: form(
                { kind: '4koma', title: '迟到的译文' },
                { body: await strip(680, 1908) },
            ),
        }),
        400,
        komaErrorResponseSchema,
    );
    assert.match(rejected.error, /已经删掉了/);
    assert.equal(rendered, 0);

    const tiny = await sharp({
        create: { width: 10, height: 10, channels: 3, background: '#ff0000' },
    })
        .png()
        .toBuffer();
    const saved = await assertContractJson(
        await f.request(TRANSLATION, {
            method: 'PUT',
            headers,
            body: form({ kind: '4koma', title: '极小图' }, { body: tiny }),
        }),
        200,
        adminKomaTranslationSaveSchema,
    );
    assert.deepEqual([saved.translation.width, saved.translation.height], [10, 10]);
});
