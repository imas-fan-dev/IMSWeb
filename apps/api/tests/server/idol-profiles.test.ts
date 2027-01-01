import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, onTestFinished, test } from 'vitest';
import {
    idolProfileDetailResponseSchema,
    idolProfileErrorResponseSchema,
    idolProfileListResponseSchema,
    idolProfileRegistryResponseSchema,
} from '@imsweb/contracts/idol-profiles';
import { idolProfilePath } from '@imsweb/contracts/paths';
import { resolveIdolProfileWebRoot } from '@/config/idol-profile';
import { safeRelativePath } from '@/domains/content/idol-profiles/asset-paths';
import type { ManagedSqlDatabase, SqlDatabase, SqlResult, SqlStatement } from '@/infra/db/sql/database';
import { SqlWikiEntityRepository } from '@/infra/db/repositories/wiki-entity-repository';
import { FilesystemIdolProfileTemplates } from '@/infra/http/filesystem/idol-profile-templates';
import type { IdolProfileTemplateStore } from '@/ports/idol-profile-templates';
import type {
    IdolProfileDetailRecord,
    IdolProfileRepository,
} from '@/ports/repositories/idol-profiles';
import type {
    IdolProfileRuntimeConfig,
    RuntimeServices,
} from '@/ports/runtime-services';
import { createWikiFixture, MemoryObjectStorage } from '../wiki/fixture';
import { createTestApp, testRequest } from './test-app';

const require = createRequire(__filename);

interface SqlitePrepared {
    all(...params: unknown[]): Record<string, unknown>[];
    get(...params: unknown[]): Record<string, unknown> | undefined;
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

interface SqliteDatabase {
    exec(sql: string): void;
    prepare(sql: string): SqlitePrepared;
    close(): void;
}

function createSqliteMemoryDatabase(): ManagedSqlDatabase {
    const { DatabaseSync } = require('node:sqlite') as {
        DatabaseSync: new (filename: string) => SqliteDatabase;
    };
    const db = new DatabaseSync(':memory:');

    const makeStatement = (sql: string, bound: unknown[] = []): SqlStatement => ({
        bind(...values: unknown[]) {
            return makeStatement(sql, values);
        },
        async first<Value = Record<string, unknown>>(column?: string): Promise<Value | null> {
            const row = db.prepare(sql).get(...bound);
            if (!row) return null;
            return (column ? row[column] : row) as Value;
        },
        async all<Row = Record<string, unknown>>(): Promise<SqlResult<Row>> {
            const results = db.prepare(sql).all(...bound) as Row[];
            return { results, success: true, meta: { changes: 0 } };
        },
        async run<Row = Record<string, unknown>>(): Promise<SqlResult<Row>> {
            const info = db.prepare(sql).run(...bound);
            return {
                results: [],
                success: true,
                meta: {
                    changes: Number(info.changes),
                    last_row_id: Number(info.lastInsertRowid),
                },
            };
        },
    });

    const adapter: ManagedSqlDatabase = {
        prepare(sql: string) {
            return makeStatement(sql);
        },
        async batch<Row = Record<string, unknown>>(statements: SqlStatement[]): Promise<SqlResult<Row>[]> {
            const out: SqlResult<Row>[] = [];
            for (const statement of statements) out.push(await statement.run<Row>());
            return out;
        },
        async executeScript(sql: string): Promise<void> {
            db.exec(sql);
        },
        async transaction<Value>(operation: (database: SqlDatabase) => Promise<Value>): Promise<Value> {
            db.exec('BEGIN');
            try {
                const value = await operation(adapter);
                db.exec('COMMIT');
                return value;
            } catch (error) {
                db.exec('ROLLBACK');
                throw error;
            }
        },
        async close(): Promise<void> {
            db.close();
        },
    };
    return adapter;
}

function makeRecord(overrides: Partial<IdolProfileDetailRecord>): IdolProfileDetailRecord {
    return {
        pageId: 1,
        pageCode: 'cg',
        slug: 'shiki',
        officialId: 1,
        nameRead: null,
        nameRomaji: null,
        cvCn: null,
        accentColor: null,
        profileColor: null,
        nameOutline: false,
        attribute: null,
        attributeCn: null,
        extraLinks: [],
        extraData: {},
        sortOrder: 1,
        characterProfileId: 1,
        catalogCharacterId: 101,
        projectCode: 'cg',
        nameJa: '一ノ瀬志希',
        nameCn: '一之濑志希',
        cvName: '藍原ことみ',
        representativeColor: '#a01b68',
        birthMonth: 5,
        birthDay: 30,
        profileUrl: 'https://zh.moegirl.org.cn/一之濑志希',
        category: 'idol',
        storyProjectCode: 'cg',
        storyName: '一之濑志希',
        unitStoryName: null,
        facts: [{ fieldKey: 'age', sortOrder: 0, valueJa: '18歳', valueCn: '18岁' }],
        texts: [
            {
                textType: 'introduction',
                textKey: '',
                sortOrder: 0,
                titleJa: null,
                titleCn: null,
                bodyJa: '化学少女',
                bodyCn: '化学少女',
            },
        ],
        assets: [{ assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/cg/shiki/thumb.webp' }],
        ...overrides,
    };
}

function buildAllNinePageRecords(): IdolProfileDetailRecord[] {
    return [
        makeRecord({
            pageId: 1,
            pageCode: '765',
            slug: 'haruka',
            characterProfileId: 1,
            catalogCharacterId: 1,
            projectCode: '765',
            nameJa: '天海春香',
            nameCn: '天海春香',
            nameRead: 'あまみはるか',
            nameRomaji: 'Amami Haruka',
            cvName: '中村繪里子',
            cvCn: '中村绘里子',
            profileColor: '#e22b30',
            representativeColor: '#e22b30',
            birthMonth: 4,
            birthDay: 3,
            storyProjectCode: '765',
            storyName: '天海春香',
            extraData: { number_765: 1, ml_slug: 'haruka' },
            texts: [
                { textType: 'chibi_line', textKey: '0', sortOrder: 0, titleJa: null, titleCn: null, bodyJa: 'プロデューサーさんっ！', bodyCn: null },
                { textType: 'chibi_line', textKey: '1', sortOrder: 1, titleJa: null, titleCn: null, bodyJa: '今日も頑張りましょう！', bodyCn: null },
            ],
            assets: [{ assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/765/haruka/thumb.webp' }],
        }),
        makeRecord({
            pageId: 2,
            pageCode: 'cg',
            slug: 'shiki',
            characterProfileId: 2,
            catalogCharacterId: 102,
            projectCode: 'cg',
            attribute: 'Cute',
            attributeCn: 'Cute',
            accentColor: '#e05096',
            storyProjectCode: 'cg',
            storyName: '一之濑志希',
            assets: [
                { assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/cg/shiki/thumb.webp' },
                { assetType: 'card', assetKey: '0', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/cg/shiki/card0.webp' },
            ],
        }),
        makeRecord({
            pageId: 3,
            pageCode: 'ml',
            slug: 'haruka',
            characterProfileId: 3,
            catalogCharacterId: 1,
            projectCode: 'ml',
            attribute: 'Princess',
            nameJa: '天海春香',
            nameCn: '天海春香',
            nameRead: 'あまみはるか',
            nameRomaji: 'Amami Haruka',
            cvName: '中村繪里子',
            cvCn: '中村绘里子',
            representativeColor: '#e22b30',
            birthMonth: 4,
            birthDay: 3,
            storyProjectCode: 'ml',
            storyName: '天海春香',
            texts: [
                { textType: 'copytext', textKey: '', sortOrder: 0, titleJa: null, titleCn: null, bodyJa: 'リボンがチャームポイント', bodyCn: '蝴蝶结是魅力点' },
                { textType: 'serif', textKey: '', sortOrder: 0, titleJa: null, titleCn: null, bodyJa: '歌います！', bodyCn: '要唱歌啦！' },
            ],
            assets: [
                { assetType: 'main', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/ml/haruka/main.webp' },
                { assetType: 'comic', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/ml/haruka/comic.webp' },
            ],
        }),
        makeRecord({
            pageId: 4,
            pageCode: 'sc',
            slug: 'luca',
            characterProfileId: 4,
            catalogCharacterId: 104,
            projectCode: 'sc',
            nameJa: '斑鳩ルカ',
            nameCn: '斑鸠路加',
            cvName: '川口莉奈',
            cvCn: '川口莉奈',
            representativeColor: '#241822',
            accentColor: '#9e1c2b',
            profileColor: '#241822',
            nameOutline: true,
            attribute: 'CoMETIK',
            attributeCn: 'CoMETIK',
            storyProjectCode: 'sc',
            storyName: '斑鸠路加',
            assets: [
                { assetType: 'official_sign', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/sc/luca/sign.webp' },
                { assetType: 'official_main', assetKey: '0', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/sc/luca/main0.webp' },
                { assetType: 'official_card', assetKey: '0', sortOrder: 0, labelJa: '衣装', labelCn: '服装', objectKey: 'idol-profiles/sc/luca/card0.webp' },
            ],
        }),
        makeRecord({
            pageId: 5,
            pageCode: 'gk',
            slug: 'kotone',
            characterProfileId: 5,
            catalogCharacterId: 105,
            projectCode: 'gk',
            nameJa: '藤田ことね',
            nameCn: '藤田琴音',
            nameRomaji: 'Fujita Kotone',
            cvName: '飯田ヒカル',
            cvCn: '饭田光',
            representativeColor: '#f8d047',
            storyProjectCode: 'gk',
            storyName: '藤田琴音',
            texts: [
                { textType: 'description', textKey: '', sortOrder: 0, titleJa: null, titleCn: null, bodyJa: 'お金が大好き', bodyCn: '最喜欢钱的偶像' },
                { textType: 'line', textKey: '0', sortOrder: 0, titleJa: null, titleCn: null, bodyJa: 'ことねちゃんです！', bodyCn: '我是言音酱！' },
            ],
            assets: [{ assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/gk/kotone/thumb.webp' }],
        }),
        makeRecord({
            pageId: 6,
            pageCode: 'sdm',
            slug: 'toma',
            characterProfileId: 6,
            catalogCharacterId: 106,
            projectCode: 'sidem',
            nameJa: '天ヶ瀬冬馬',
            nameCn: '天濑冬马',
            nameRead: 'あまがせとうま',
            cvName: '寺島拓篤',
            cvCn: '寺岛拓笃',
            representativeColor: '#f32237',
            attribute: 'Physical',
            attributeCn: 'Physical',
            storyProjectCode: null,
            storyName: null,
            unitStoryName: 'Jupiter',
            assets: [
                { assetType: 'up', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/sdm/toma/up.webp' },
                { assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/sdm/toma/thumb.webp' },
            ],
        }),
        makeRecord({
            pageId: 7,
            pageCode: 'sdm',
            slug: 'ryo',
            sortOrder: 2,
            characterProfileId: 7,
            catalogCharacterId: 107,
            projectCode: 'sidem',
            nameJa: '秋月涼',
            nameCn: '秋月凉（SideM）',
            cvName: '三瓶由布子',
            representativeColor: '#70c476',
            storyProjectCode: null,
            storyName: null,
            unitStoryName: 'F-LAGS',
        }),
        makeRecord({
            pageId: 8,
            pageCode: 'va',
            slug: 'manaka',
            characterProfileId: 8,
            catalogCharacterId: 108,
            projectCode: '876',
            nameJa: '灯里愛夏',
            nameCn: '灯里爱夏',
            cvName: '—',
            representativeColor: '#f33b56',
            storyProjectCode: '876',
            storyName: '灯里爱夏',
            extraLinks: [
                { linkType: 'x', label: 'X', url: 'https://x.com/TomoriManaka' },
                { linkType: 'youtube', label: 'YouTube', url: 'https://youtube.com/@TomoriManaka' },
            ],
            texts: [
                { textType: 'hashtag', textKey: '0', sortOrder: 0, titleJa: 'ファンネーム', titleCn: '粉丝名', bodyJa: 'まなかーず', bodyCn: '爱夏粉' },
                { textType: 'self_review', textKey: '0', sortOrder: 0, titleJa: '歌唱', titleCn: '歌唱', bodyJa: '★★★★☆', bodyCn: '★★★★☆' },
                { textType: 'statement', textKey: 's1', sortOrder: 0, titleJa: '抱負', titleCn: '抱负', bodyJa: 'トップアイドル！', bodyCn: '成为顶级偶像！' },
            ],
            assets: [
                { assetType: 'costume', assetKey: 'c1', sortOrder: 0, labelJa: '制服', labelCn: '制服', objectKey: 'idol-profiles/va/manaka/c1.webp' },
                { assetType: 'costume_thumb', assetKey: 'c1', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/va/manaka/c1_t.webp' },
            ],
        }),
        makeRecord({
            pageId: 9,
            pageCode: '876',
            slug: 'ryo',
            sortOrder: 3,
            characterProfileId: 9,
            catalogCharacterId: 109,
            projectCode: '876',
            nameJa: '秋月涼',
            nameCn: '秋月凉',
            nameRead: 'あきづきりょう',
            nameRomaji: 'Akizuki Ryo',
            cvName: '三瓶由布子',
            cvCn: '三瓶由布子',
            profileColor: '#66cc77',
            representativeColor: '#66cc77',
            birthMonth: 9,
            birthDay: 15,
            storyProjectCode: '876',
            storyName: '秋月凉',
            extraData: {
                shots: 3,
                top_screen_object_key: 'idol-profiles/876/ryo/top.webp',
                later: {
                    sdm_slug: 'ryo',
                    image_object_keys: ['idol-profiles/876/ryo/later1.webp'],
                    quote_ja: 'F-LAGSとして！',
                    quote_cn: '作为 F-LAGS 的一员！',
                },
            },
            assets: [{ assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/876/ryo/thumb.webp' }],
        }),
        makeRecord({
            pageId: 10,
            pageCode: '961',
            slug: 'leon',
            sortOrder: 1,
            characterProfileId: 10,
            catalogCharacterId: 110,
            projectCode: '961',
            nameJa: '玲音',
            nameCn: '玲音',
            nameRead: 'れおん',
            nameRomaji: 'Leon',
            cvName: '茅原実里',
            cvCn: '茅原实里',
            profileColor: '#5a3d9c',
            representativeColor: '#5a3d9c',
            birthMonth: null,
            birthDay: null,
            storyProjectCode: 'ml',
            storyName: '玲音',
            extraData: {
                unit: '961',
                affiliation: '961',
                appearances: [
                    { year: '2014', title: { jp: 'OFA', cn: '偶像大师 全力以赴' }, note: { jp: '初登場', cn: '首次登场' } },
                ],
            },
            assets: [
                { assetType: 'thumb', assetKey: '', sortOrder: 0, labelJa: null, labelCn: null, objectKey: 'idol-profiles/961/leon/thumb.webp' },
                { assetType: 'visual', assetKey: '', sortOrder: 0, labelJa: '主視覚', labelCn: '主视觉', objectKey: 'idol-profiles/961/leon/visual.webp' },
            ],
        }),
    ];
}

function createIdolProfileRepository(records: IdolProfileDetailRecord[]): IdolProfileRepository {
    return {
        async findRevision() {
            return `rev-${records.length}`;
        },
        async listPages() {
            return records;
        },
        async findPage(pageCode, slug) {
            return records.find((record) => record.pageCode === pageCode && record.slug === slug) ?? null;
        },
    };
}

function createIdolProfileApp(options: {
    records?: IdolProfileDetailRecord[];
    templates?: IdolProfileTemplateStore;
    storage?: MemoryObjectStorage;
    idolProfileConfig?: Partial<IdolProfileRuntimeConfig>;
} = {}) {
    const records = options.records ?? buildAllNinePageRecords();
    const storage = options.storage ?? new MemoryObjectStorage();
    const templates = options.templates ?? new FilesystemIdolProfileTemplates(resolveIdolProfileWebRoot());
    const services: RuntimeServices = {
        idolProfiles: createIdolProfileRepository(records),
        idolProfileTemplates: templates,
        storage,
        config: {
            idolProfile: {
                infoHomeUrl: '/',
                storyDetailBaseUrl: '/story',
                disableOutboundNavigation: false,
                namecardWallUrlTemplate: '/community/namecards?character={catalog_id}',
                ...options.idolProfileConfig,
            },
        },
    };
    return { app: createTestApp(services), storage };
}

describe('Idol profile Hono routes (/idols/*)', () => {
    test('GET /idols and /idols/ redirect to infoHomeUrl or render landing HTML when outbound navigation is disabled', async () => {
        // 有总介绍页模板时直接渲染总介绍页（带路径重写与 CSP）
        const { app: withArchive } = createIdolProfileApp();
        for (const path of [idolProfilePath(), `${idolProfilePath()}/`]) {
            const response = await testRequest(withArchive, path);
            assert.equal(response.status, 200, path);
            assert.match(response.headers.get('content-security-policy') ?? '', /default-src 'self'/);
            const html = await response.text();
            assert.match(html, /data-archive-prefix="\/idols"/);
            assert.match(html, /\/idols\/web\/home\//);
        }

        // 无 index.html 模板时回退到 302 跳转或禁用出站说明页
        const missingIndex: IdolProfileTemplateStore = { async read() { return null; } };
        const { app } = createIdolProfileApp({ templates: missingIndex });
        for (const path of [idolProfilePath(), `${idolProfilePath()}/`]) {
            const response = await testRequest(app, path);
            assert.equal(response.status, 302, path);
            assert.equal(response.headers.get('location'), '/');
        }

        const disabled = createIdolProfileApp({
            templates: missingIndex,
            idolProfileConfig: { disableOutboundNavigation: true },
        }).app;
        const landing = await testRequest(disabled, idolProfilePath());
        assert.equal(landing.status, 200);
        assert.match(landing.headers.get('content-security-policy') ?? '', /default-src 'self'/);
        assert.match(await landing.text(), /偶像个人介绍/);
    });

    test('GET /idols/api/idols and /idols/api/registry conform to @imsweb/contracts/idol-profiles', async () => {
        const { app } = createIdolProfileApp();

        const listResponse = await testRequest(app, idolProfilePath('/api/idols'));
        assert.equal(listResponse.status, 200);
        assert.equal(listResponse.headers.get('cache-control'), 'public, max-age=60');
        const listBody = idolProfileListResponseSchema.parse(await listResponse.json());
        assert.equal(listBody.franchises[0]?.franchise_id, '765');
        assert.equal(listBody.franchises.at(-1)?.franchise_id, '961');
        assert.equal(listBody.idols.length, 10);
        const listShiki = listBody.idols.find((item) => item.key === 'cg:shiki');
        assert.deepEqual(listShiki?.extra_story_links, [
            { label: '百万联动卡剧情', url: '/story?agency=ml&idol=346#story-card-2913' },
        ]);
        const listLeon = listBody.idols.find((item) => item.key === '961:leon');
        assert.deepEqual(listLeon?.extra_story_links, [
            { label: '百万卡剧情', url: '/story?agency=ml&idol=%E7%8E%B2%E9%9F%B3' },
        ]);

        const registryResponse = await testRequest(app, idolProfilePath('/api/registry'));
        assert.equal(registryResponse.status, 200);
        const registryBody = idolProfileRegistryResponseSchema.parse(await registryResponse.json());
        assert.ok('profiles' in registryBody);
        assert.equal(registryBody.profiles.length, 10);

        const hitResponse = await testRequest(app, idolProfilePath('/api/registry?key=gk:kotone'));
        assert.equal(hitResponse.status, 200);
        const hitBody = idolProfileRegistryResponseSchema.parse(await hitResponse.json());
        assert.ok(!('profiles' in hitBody));
        assert.equal(hitBody.key, 'gk:kotone');
        assert.equal(hitBody.name_cn, '藤田言音');

        const missResponse = await testRequest(app, idolProfilePath('/api/registry?key=gk:missing'));
        assert.equal(missResponse.status, 404);
        const missBody = idolProfileErrorResponseSchema.parse(await missResponse.json());
        assert.equal(missBody.error, 'Idol not found');
    });

    test('GET /idols/:page/api/idol covers all 9 pages, extra links, official translations, and 404s', async () => {
        const { app } = createIdolProfileApp();
        const cases: Array<[string, string, (body: any) => void]> = [
            ['765', 'haruka', (body) => {
                assert.deepEqual(body.chibi_lines, [
                    { jp: 'プロデューサーさんっ！', cn: null },
                    { jp: '今日も頑張りましょう！', cn: null },
                ]);
                assert.equal(body.color, '#e22b30');
                assert.equal(body.color_765, '#e22b30');
                assert.equal(body.number_765, 1);
                assert.equal(body.ml_detail_url, '/idols/ml/idol?id=haruka');
                assert.equal(body.home_story_url, '/story?agency=765&idol=%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99');
                assert.equal(body.story_url, '/story?agency=ml&idol=%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99');
            }],
            ['cg', 'shiki', (body) => {
                assert.deepEqual(body.extra_story_links, [
                    { label: '百万联动卡剧情', url: '/story?agency=ml&idol=346#story-card-2913' },
                ]);
            }],
            ['ml', 'haruka', (body) => {
                assert.equal(body.color, '#e22b30');
                assert.equal(body.home_profile_url, '/idols/765/idol?id=haruka');
                assert.equal(body.has_comic, true);
            }],
            ['sc', 'luca', (body) => {
                assert.equal(body.name_cn, '斑鸠琉花');
                assert.equal(body.official_cards.length, 1);
            }],
            ['gk', 'kotone', (body) => {
                assert.equal(body.color, '#f8d047');
                assert.equal(body.cv_cn, '饭田光');
                assert.equal(body.name_cn, '藤田言音');
                assert.equal(body.line[0]?.cn, '我是言音酱！');
            }],
            ['sdm', 'toma', (body) => {
                assert.equal(body.story_url, '/story?agency=sidem&idol=Jupiter');
            }],
            ['va', 'manaka', (body) => {
                assert.equal(body.story_url, '');
                assert.equal(body.costumes.length, 1);
                assert.equal(body.statements.length, 1);
            }],
            ['876', 'ryo', (body) => {
                assert.equal(body.shots, 3);
                assert.equal(body.later?.sdm_id, 'ryo');
                assert.deepEqual(body.later?.images, ['/idols/images/876/ryo/later1.webp']);
            }],
            ['961', 'leon', (body) => {
                assert.equal(body.appearances.length, 1);
                assert.equal(body.visual.src, '/idols/images/961/leon/visual.webp');
                assert.equal(body.story_url, '/story?agency=ml&idol=%E7%8E%B2%E9%9F%B3');
                assert.deepEqual(body.extra_story_links, [
                    { label: '百万卡剧情', url: '/story?agency=ml&idol=%E7%8E%B2%E9%9F%B3' },
                ]);
            }],
        ];

        for (const [page, id, check] of cases) {
            const response = await testRequest(app, idolProfilePath(`/${page}/api/idol?id=${id}`));
            assert.equal(response.status, 200, `${page}:${id}`);
            const parsed = idolProfileDetailResponseSchema.parse(await response.json());
            check(parsed);
        }

        const missingId = await testRequest(app, idolProfilePath('/cg/api/idol?id=nobody'));
        assert.equal(missingId.status, 404);
        assert.equal(idolProfileErrorResponseSchema.parse(await missingId.json()).error, 'Idol not found');

        const missingPage = await testRequest(app, idolProfilePath('/unknown/api/idol?id=haruka'));
        assert.equal(missingPage.status, 404);
        assert.equal(typeof idolProfileErrorResponseSchema.parse(await missingPage.json()).error, 'string');
    });

    test('GET /idols/profile resolves agency+idol, key, and catalog_id redirects and renders 404 HTML on miss', async () => {
        const { app } = createIdolProfileApp();
        const redirects: Array<[string, string]> = [
            ['agency=876&idol=' + encodeURIComponent('秋月凉'), '/idols/876/idol?id=ryo'],
            ['agency=sidem&idol=' + encodeURIComponent('秋月凉（SideM）'), '/idols/sdm/idol?id=ryo'],
            ['agency=ml&idol=' + encodeURIComponent('玲音'), '/idols/961/idol?id=leon'],
            ['agency=gk&idol=' + encodeURIComponent('藤田言音'), '/idols/gk/idol?id=kotone'],
            ['agency=sc&idol=' + encodeURIComponent('斑鸠路加'), '/idols/sc/idol?id=luca'],
            ['agency=sidem&idol=Jupiter', '/idols/sdm/idol?id=toma'],
            ['key=961:leon', '/idols/961/idol?id=leon'],
            ['catalog_id=108', '/idols/va/idol?id=manaka'],
            // 天海春香在本家与百万各有一页，共用一个角色编号：按来源企划挑
            [`agency=${encodeURIComponent('百万现场')}&idol=${encodeURIComponent('天海春香')}&catalog_id=1`, '/idols/ml/idol?id=haruka'],
            [`agency=765PRO&idol=${encodeURIComponent('天海春香')}&catalog_id=1`, '/idols/765/idol?id=haruka'],
        ];

        for (const [query, expectedLocation] of redirects) {
            const response = await testRequest(app, idolProfilePath(`/profile?${query}`));
            assert.equal(response.status, 302, query);
            assert.equal(response.headers.get('location'), expectedLocation);
        }

        const miss = await testRequest(app, idolProfilePath('/profile?agency=cg&idol=' + encodeURIComponent('未收录角色')));
        assert.equal(miss.status, 404);
        assert.match(miss.headers.get('content-type') ?? '', /text\/html/);
        const html = await miss.text();
        assert.match(html, /暂未找到个人介绍/);
        assert.match(html, /未收录角色/);
    });

    test('GET /idols/:page/idol and idol.html rewrite static paths and return 404 when template is missing', async () => {
        const { app } = createIdolProfileApp();
        for (const route of [
            idolProfilePath('/876/idol'),
            idolProfilePath('/876/idol.html'),
            idolProfilePath('/cg/idol'),
            idolProfilePath('/961/idol'),
        ]) {
            const response = await testRequest(app, route);
            assert.equal(response.status, 200, route);
            assert.match(response.headers.get('content-security-policy') ?? '', /default-src 'self'/);
            const html = await response.text();
            assert.match(html, /data-archive-prefix="\/idols"/);
            assert.match(html, /href="\/idols\/\?tab=/);
            assert.match(html, /\/idols\/web\//);
            assert.match(html, /\/idols\/images\//);
            assert.equal(html.includes('data.js'), false);
        }

        const missingTemplates = createIdolProfileApp({
            templates: { async read() { return null; } },
        }).app;
        const missing = await testRequest(missingTemplates, idolProfilePath('/cg/idol'));
        assert.equal(missing.status, 404);
        assert.equal(await missing.text(), 'Not Found');
    });

    test('GET /idols/web assets rewrite CSS url() and reject traversal, null bytes, .json, data.js, and non-whitelisted suffixes', async () => {
        const { app } = createIdolProfileApp();

        const cssResponse = await testRequest(app, idolProfilePath('/web/ml/site.css'));
        assert.equal(cssResponse.status, 200);
        assert.match(cssResponse.headers.get('content-type') ?? '', /text\/css/);
        const css = await cssResponse.text();
        assert.match(css, /url\("\/idols\/web\/ml\/valance\.svg"\)/);
        assert.match(css, /url\("\/idols\/images\/ml\/site\/official\/ribbon\.webp"\)/);

        assert.equal(safeRelativePath('../package.json'), null);
        assert.equal(safeRelativePath('cg/../secret.js'), null);
        assert.equal(safeRelativePath('%2e%2e/secret.js'), null);
        assert.equal(safeRelativePath('cg/app.js\u0000.png'), null);
        for (const forbidden of [
            '/web/%252e%252e/secret.js',
            '/web/cg/%252e%252e/%252e%252e/secret.js',
            '/web/cg/app.js%00.png',
        ]) {
            const response = await testRequest(app, idolProfilePath(forbidden));
            assert.equal(response.status, 403, forbidden);
            assert.equal(await response.text(), 'Forbidden');
        }

        for (const rejected of [
            '/web/cg/data.json',
            '/web/876/data.js',
            '/web/cg/notes.md',
            '/web/cg/app.js.map',
        ]) {
            const response = await testRequest(app, idolProfilePath(rejected));
            assert.equal(response.status, 404, rejected);
            assert.equal(await response.text(), 'Not Found');
        }
    });

    test('GET /idols/images routes serve object storage bytes, fall back to .webp, support 304 and .svg, and reject traversal', async () => {
        const storage = new MemoryObjectStorage();
        const webpBytes = new Uint8Array([82, 73, 70, 70]);
        const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
        storage.seed('idol-profiles/cg/shiki/thumb.webp', webpBytes, 'image/webp');
        storage.seed('idol-profiles/sdm/toma/up.webp', webpBytes, 'image/webp');
        storage.seed('idol-profiles/ml/haruka/main.png.webp', webpBytes, 'image/webp');
        storage.seed('idol-profiles/va/manaka/mark.svg', svgBytes, 'image/svg+xml');
        const { app } = createIdolProfileApp({ storage });

        const hit = await testRequest(app, idolProfilePath('/images/cg/shiki/thumb.webp'));
        assert.equal(hit.status, 200);
        assert.equal(hit.headers.get('content-type'), 'image/webp');
        const etag = hit.headers.get('etag');
        assert.ok(etag);
        assert.deepEqual(new Uint8Array(await hit.arrayBuffer()), webpBytes);

        const notModified = await testRequest(app, idolProfilePath('/images/cg/shiki/thumb.webp'), {
            headers: { 'If-None-Match': etag },
        });
        assert.equal(notModified.status, 304);

        const fallback = await testRequest(app, idolProfilePath('/images/sdm/toma/up.png'));
        assert.equal(fallback.status, 200);
        assert.equal(fallback.headers.get('content-type'), 'image/webp');

        const doubleSuffixFallback = await testRequest(app, idolProfilePath('/images/ml/haruka/main.png'));
        assert.equal(doubleSuffixFallback.status, 200);
        assert.equal(doubleSuffixFallback.headers.get('content-type'), 'image/webp');

        const svg = await testRequest(app, idolProfilePath('/images/va/manaka/mark.svg'));
        assert.equal(svg.status, 200);
        assert.equal(svg.headers.get('content-type'), 'image/svg+xml');

        assert.equal(safeRelativePath('../secret.webp'), null);
        assert.equal(safeRelativePath('cg/../secret.webp'), null);
        assert.equal(safeRelativePath('%2e%2e/secret.webp'), null);
        assert.equal(safeRelativePath('cg/shiki/thumb.webp\u0000.png'), null);
        for (const forbidden of [
            '/images/%252e%252e/secret.webp',
            '/images/cg/%252e%252e/secret.webp',
            '/images/cg/shiki/thumb.webp%00.png',
        ]) {
            const response = await testRequest(app, idolProfilePath(forbidden));
            assert.equal(response.status, 403, forbidden);
            assert.equal(await response.text(), 'Forbidden');
        }

        const miss = await testRequest(app, idolProfilePath('/images/cg/shiki/missing.webp'));
        assert.equal(miss.status, 404);
        assert.equal(await miss.text(), 'Not Found');
    });

    test('/api/wiki/stories gates hasIdolProfile and idolProfileMembers against catalog_character_profile_pages', async () => {
        const database = createSqliteMemoryDatabase();
        onTestFinished(() => database.close());
        await database.executeScript(`
            CREATE TABLE projects (id INTEGER PRIMARY KEY, code TEXT NOT NULL);
            CREATE TABLE catalog_character_project_profiles (
                id INTEGER PRIMARY KEY,
                character_id INTEGER NOT NULL,
                project_id INTEGER NOT NULL,
                name_cn TEXT NOT NULL,
                representative_color TEXT
            );
            CREATE TABLE catalog_group_project_profiles (
                id INTEGER PRIMARY KEY,
                group_id INTEGER NOT NULL,
                project_id INTEGER NOT NULL
            );
            CREATE TABLE catalog_group_members (
                group_id INTEGER NOT NULL,
                character_id INTEGER NOT NULL,
                display_order INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE wiki_entries (
                id INTEGER PRIMARY KEY,
                project_id INTEGER NOT NULL,
                local_name_cn TEXT NOT NULL,
                character_profile_id INTEGER,
                group_profile_id INTEGER,
                deleted_at TEXT
            );
            CREATE TABLE catalog_character_profile_pages (
                id INTEGER PRIMARY KEY,
                character_profile_id INTEGER NOT NULL,
                page_code TEXT NOT NULL,
                slug TEXT NOT NULL,
                is_visible INTEGER NOT NULL DEFAULT 1
            );
            INSERT INTO projects VALUES (3, 'cg'), (4, 'ml'), (5, 'sidem'), (9, '961');
            INSERT INTO catalog_character_project_profiles VALUES
                (10, 100, 3, '一之濑志希', '#a01b68'),
                (11, 101, 3, '宫本芙蕾德莉卡', '#dd3f8e'),
                (12, 102, 5, '天濑冬马', '#f32237'),
                (13, 103, 5, '伊集院北斗', '#184589'),
                (14, 104, 9, '玲音', '#5a3d9c');
            INSERT INTO catalog_group_project_profiles VALUES (20, 200, 5);
            INSERT INTO catalog_group_members VALUES (200, 102, 0), (200, 103, 1);
            INSERT INTO wiki_entries VALUES
                (1, 3, '一之濑志希', 10, NULL, NULL),
                (2, 5, 'Jupiter', NULL, 20, NULL),
                (3, 4, '346', NULL, NULL, NULL),
                (4, 4, '玲音', NULL, NULL, NULL);
            INSERT INTO catalog_character_profile_pages VALUES
                (1, 10, 'cg', 'shiki', 1),
                (2, 11, 'cg', 'frederica', 1),
                (3, 12, 'sdm', 'toma', 1),
                (4, 13, 'sdm', 'hokuto', 1),
                (5, 14, '961', 'leon', 1);
        `);

        const entityRepo = new SqlWikiEntityRepository(database);
        const fixture = createWikiFixture();
        const mlAgency = fixture.story.agencies.find((agency) => agency.code === 'ml')!;
        const sdmAgency = fixture.story.agencies.find((agency) => agency.code === 'sidem')!;
        const cgAgency = fixture.story.agencies.find((agency) => agency.code === 'cg')!;
        fixture.story.idols.push(
            { ...fixture.story.idols[0]!, id: 101, agency_id: cgAgency.id, agency_code: 'cg', agency_name: cgAgency.name_cn, agency_color: cgAgency.color, name_cn: '一之濑志希', folder_name: 'ichinose_shiki' },
            { ...fixture.story.idols[0]!, id: 102, agency_id: sdmAgency.id, agency_code: 'sidem', agency_name: sdmAgency.name_cn, agency_color: sdmAgency.color, name_cn: 'Jupiter', folder_name: 'jupiter', entry_kind: 'story', entry_subtype: 'other' },
            { ...fixture.story.idols[0]!, id: 103, agency_id: mlAgency.id, agency_code: 'ml', agency_name: mlAgency.name_cn, agency_color: mlAgency.color, name_cn: '346', folder_name: '346', entry_kind: 'story', entry_subtype: 'other' },
            { ...fixture.story.idols[0]!, id: 104, agency_id: mlAgency.id, agency_code: 'ml', agency_name: mlAgency.name_cn, agency_color: mlAgency.color, name_cn: '玲音', folder_name: 'leon' },
        );
        const sqlEntryIdByWikiId = new Map<number, number>([[101, 1], [102, 2], [103, 3], [104, 4]]);
        fixture.story.findIdolProfileAvailability = (idolId) =>
            entityRepo.findIdolProfileAvailability(sqlEntryIdByWikiId.get(idolId) ?? -1);

        const fetchStories = async (agency: string, idol: string) => {
            const response = await fixture.app.request(
                `/api/wiki/stories?agency=${encodeURIComponent(agency)}&idol=${encodeURIComponent(idol)}`,
            );
            assert.equal(response.status, 200);
            return response.json() as Promise<{ hasIdolProfile: boolean; idolProfileMembers: unknown[] }>;
        };

        const shiki = await fetchStories('cg', '一之濑志希');
        assert.equal(shiki.hasIdolProfile, true);
        assert.deepEqual(shiki.idolProfileMembers, []);

        const jupiter = await fetchStories('sidem', 'Jupiter');
        assert.equal(jupiter.hasIdolProfile, false);
        assert.deepEqual(jupiter.idolProfileMembers, [
            { name: '天濑冬马', agencyCode: 'sidem', color: '#f32237' },
            { name: '伊集院北斗', agencyCode: 'sidem', color: '#184589' },
        ]);

        const ml346 = await fetchStories('ml', '346');
        assert.equal(ml346.hasIdolProfile, false);
        assert.deepEqual(ml346.idolProfileMembers, [
            { name: '一之濑志希', agencyCode: 'cg', color: '#a01b68' },
            { name: '宫本芙蕾德莉卡', agencyCode: 'cg', color: '#dd3f8e' },
        ]);

        const mlLeon = await fetchStories('ml', '玲音');
        assert.equal(mlLeon.hasIdolProfile, true);
        assert.deepEqual(mlLeon.idolProfileMembers, []);

        // Empty/hidden extension table gates off all profile links and members.
        await database.executeScript('DELETE FROM catalog_character_profile_pages');

        for (const [agency, idol] of [
            ['cg', '一之濑志希'],
            ['sidem', 'Jupiter'],
            ['ml', '346'],
            ['ml', '玲音'],
        ]) {
            const gated = await fetchStories(agency, idol);
            assert.equal(gated.hasIdolProfile, false, `${agency}:${idol}`);
            assert.deepEqual(gated.idolProfileMembers, [], `${agency}:${idol}`);
        }
    });
});
