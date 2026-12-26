import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Pool, type PoolClient } from 'pg';
import { createClient } from 'redis';
import { parseNodeCacheConfig } from '../../apps/api/src/config/cache.ts';
import { parseNodeDatabaseConfig } from '../../apps/api/src/config/database.ts';

const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_DATASET = path.join(REPO_ROOT, 'data/idol-profile/cleaned-dataset.json');
const DEFAULT_REPORT = path.join(REPO_ROOT, 'data/idol-profile/reconciliation-report.json');

const PAGE_TO_PROJECT_CODE: Record<string, string> = {
    cg: 'cg',
    ml: 'ml',
    sc: 'sc',
    gk: 'gk',
    sdm: 'sidem',
    va: '876',
    '765': '765',
    '876': '876',
    '961': '765',
};

const MATCH_ALIASES: Record<string, string[]> = {
    'gk:kotone': ['藤田琴音'],
    'sc:luca': ['斑鸠路加'],
    'sdm:ryo': ['秋月凉（SideM）'],
    'sdm:asselin': ['阿修兰·别西卜II世'],
};

interface CleanedPage {
    page_code: string;
    slug: string;
    official_id: number | null;
    name_read: string | null;
    name_romaji: string | null;
    cv_cn: string | null;
    accent_color: string | null;
    profile_color: string | null;
    name_outline: boolean;
    attribute: string | null;
    attribute_cn: string | null;
    extra_links: Array<{ link_type: string; label: string; url: string }>;
    extra_data: Record<string, unknown>;
    sort_order: number;
    is_visible: boolean;
    match_hints: {
        name_ja: string;
        name_cn: string | null;
        raw_name_cn: string | null;
        cv_ja: string | null;
    };
}

interface CleanedFact {
    page_code: string;
    slug: string;
    field_key: string;
    sort_order: number;
    value_ja: string | null;
    value_cn: string | null;
}

interface CleanedText {
    page_code: string;
    slug: string;
    text_type: string;
    text_key: string;
    sort_order: number;
    title_ja: string | null;
    title_cn: string | null;
    body_ja: string | null;
    body_cn: string | null;
}

interface CleanedAsset {
    page_code: string;
    slug: string;
    asset_type: string;
    asset_key: string;
    sort_order: number;
    label_ja: string | null;
    label_cn: string | null;
    source_path: string;
    object_key: string;
}

interface ColorRule {
    page_code: string;
    slug: string;
    mode:
        | 'overwrite'
        | 'fill_null'
        | 'fill_null_and_lowercase'
        | 'lowercase_existing_only';
    color: string | null;
}

interface CleanedDataset {
    pages: CleanedPage[];
    facts: CleanedFact[];
    texts: CleanedText[];
    assets: CleanedAsset[];
    catalogBackfills: {
        profileUrls: Array<{ page_code: string; slug: string; profile_url: string }>;
        representativeColorRules: ColorRule[];
    };
}

interface CatalogProfileRow {
    id: number;
    character_id: number;
    project_id: number;
    project_code: string;
    name_cn: string;
    name_ja: string | null;
    name_en: string | null;
    aliases: string | null;
    representative_color: string | null;
    birth_month: number | null;
    birth_day: number | null;
    profile_url: string | null;
    revision: number;
}

interface CliOptions {
    apply: boolean;
    datasetPath: string;
    reportPath: string;
}

function parseArgs(argv: string[]): CliOptions {
    const opts: CliOptions = {
        apply: false,
        datasetPath: DEFAULT_DATASET,
        reportPath: DEFAULT_REPORT,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--') continue;
        if (arg === '--apply') opts.apply = true;
        else if (arg === '--dry-run') opts.apply = false;
        else if (arg === '--dataset' && argv[i + 1]) {
            opts.datasetPath = path.resolve(argv[++i]);
        } else if (arg === '--report' && argv[i + 1]) {
            opts.reportPath = path.resolve(argv[++i]);
        } else if (arg === '--help' || arg === '-h') {
            process.stdout.write(
                'Usage: tsx scripts/idol-profile/import-profiles.ts [--dry-run | --apply] [--dataset FILE] [--report FILE]\n'
            );
            process.exit(0);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return opts;
}

async function resolveTargetEnvironment(): Promise<NodeJS.ProcessEnv> {
    if (process.env.DATABASE_URL?.trim()) {
        return process.env;
    }
    const devEnvModuleUrl = pathToFileURL(
        path.join(REPO_ROOT, 'scripts/development/dev-environment.mjs')
    ).href;
    const devEnv = (await import(devEnvModuleUrl)) as {
        resolveDevelopmentConfiguration: () => { apiEnvironment: Record<string, string> };
    };
    const resolved = devEnv.resolveDevelopmentConfiguration().apiEnvironment;
    return {
        ...resolved,
        ...process.env,
    };
}

function normalizeName(value: string | null | undefined): string {
    if (!value) return '';
    return value
        .normalize('NFKC')
        .replace(/[・･·•]/g, '·')
        .replace(/\s+/g, '')
        .toLowerCase();
}

function scoreCatalogCandidate(candidate: CatalogProfileRow): number {
    return (
        (candidate.name_ja ? 100_000 : 0) +
        (candidate.birth_month !== null ? 10_000 : 0) +
        (candidate.representative_color ? 1_000 : 0) +
        candidate.id
    );
}

function resolveCatalogProfile(
    page: CleanedPage,
    byProjectCode: Map<string, CatalogProfileRow[]>,
    byId: Map<number, CatalogProfileRow>
): CatalogProfileRow {
    const key = `${page.page_code}:${page.slug}`;
    if (key === '876:ryo') {
        const explicit = byId.get(371);
        if (!explicit || explicit.project_code !== '876') {
            throw new Error('Expected catalog_character_project_profiles.id = 371 in project 876 for 876:ryo');
        }
        return explicit;
    }

    const projectCode = PAGE_TO_PROJECT_CODE[page.page_code];
    if (!projectCode) {
        throw new Error(`No project code mapping for page_code=${page.page_code}`);
    }
    const candidates = byProjectCode.get(projectCode) || [];
    const wantedNames = new Set(
        [
            page.match_hints.name_cn,
            page.match_hints.raw_name_cn,
            page.match_hints.name_ja,
            ...(MATCH_ALIASES[key] || []),
        ]
            .map(normalizeName)
            .filter(Boolean)
    );

    const hits = candidates.filter((candidate) => {
        const names = [
            candidate.name_cn,
            candidate.name_ja,
            candidate.name_en,
            ...(candidate.aliases ? candidate.aliases.split(/\r?\n/) : []),
        ]
            .map(normalizeName)
            .filter(Boolean);
        return names.some((n) => wantedNames.has(n));
    });

    if (hits.length === 0) {
        throw new Error(`Unmatched catalog profile for ${key} (${page.match_hints.name_cn})`);
    }
    hits.sort((a, b) => scoreCatalogCandidate(b) - scoreCatalogCandidate(a));
    return hits[0];
}

async function inspectAndBindWikiEntry(
    client: PoolClient,
    target: {
        entryId: number;
        expectedProjectId: number;
        targetCharacterProfileId: number;
        savepointName: string;
    },
    apply: boolean
): Promise<{
    entryId: number;
    targetCharacterProfileId: number;
    before: {
        projectId: number;
        characterProfileId: number | null;
        localNameCn: string;
        bindingRevision: number;
    } | null;
    triggerDefinition: string | null;
    functionDefinition: string | null;
    status: 'already_bound' | 'would_bind' | 'bound' | 'blocked_by_trigger' | 'missing';
    errorMessage: string | null;
}> {
    const entryRes = await client.query<{
        id: number;
        project_id: number;
        character_profile_id: number | null;
        group_profile_id: number | null;
        local_name_cn: string;
        binding_revision: number;
    }>(
        `SELECT id, project_id, character_profile_id, group_profile_id, local_name_cn, binding_revision
         FROM public.wiki_entries
         WHERE id = $1`,
        [target.entryId]
    );
    const trigRes = await client.query<{
        trigger_def: string | null;
        func_def: string | null;
    }>(
        `SELECT
            (SELECT pg_get_triggerdef(oid) FROM pg_trigger WHERE tgname = 'wiki_entry_name_integrity' LIMIT 1) AS trigger_def,
            (SELECT pg_get_functiondef('public.wiki_check_entry_name_change()'::regprocedure)) AS func_def`
    );
    const triggerDefinition = trigRes.rows[0]?.trigger_def || null;
    const functionDefinition = trigRes.rows[0]?.func_def || null;

    if (entryRes.rows.length === 0) {
        return {
            entryId: target.entryId,
            targetCharacterProfileId: target.targetCharacterProfileId,
            before: null,
            triggerDefinition,
            functionDefinition,
            status: 'missing',
            errorMessage: null,
        };
    }
    const row = entryRes.rows[0];
    const currentCharacterProfileId =
        row.character_profile_id === null ? null : Number(row.character_profile_id);
    const currentGroupProfileId =
        row.group_profile_id === null ? null : Number(row.group_profile_id);
    const before = {
        projectId: Number(row.project_id),
        characterProfileId: currentCharacterProfileId,
        localNameCn: row.local_name_cn,
        bindingRevision: Number(row.binding_revision),
    };

    if (currentCharacterProfileId === target.targetCharacterProfileId) {
        return {
            entryId: target.entryId,
            targetCharacterProfileId: target.targetCharacterProfileId,
            before,
            triggerDefinition,
            functionDefinition,
            status: 'already_bound',
            errorMessage: null,
        };
    }

    if (
        before.projectId !== target.expectedProjectId ||
        currentCharacterProfileId !== null ||
        currentGroupProfileId !== null
    ) {
        return {
            entryId: target.entryId,
            targetCharacterProfileId: target.targetCharacterProfileId,
            before,
            triggerDefinition,
            functionDefinition,
            status: 'blocked_by_trigger',
            errorMessage: `wiki_entries.id=${target.entryId} cannot be bound: project_id=${before.projectId}, character_profile_id=${currentCharacterProfileId}, group_profile_id=${currentGroupProfileId}`,
        };
    }

    await client.query(`SAVEPOINT ${target.savepointName}`);
    try {
        // Test immediate constraint trigger behavior without touching local_name_cn or catalog name_cn.
        await client.query('SET CONSTRAINTS public.wiki_entry_name_integrity IMMEDIATE');
        await client.query(
            `UPDATE public.wiki_entries
             SET character_profile_id = $1,
                 binding_revision = binding_revision + 1
             WHERE id = $2
               AND project_id = $3
               AND character_profile_id IS NULL
               AND group_profile_id IS NULL`,
            [target.targetCharacterProfileId, target.entryId, target.expectedProjectId]
        );
        await client.query(
            `UPDATE public.wiki_project_settings
             SET layout_revision = layout_revision + 1
             WHERE project_id = $1`,
            [target.expectedProjectId]
        );
        if (!apply) {
            await client.query(`ROLLBACK TO SAVEPOINT ${target.savepointName}`);
            return {
                entryId: target.entryId,
                targetCharacterProfileId: target.targetCharacterProfileId,
                before,
                triggerDefinition,
                functionDefinition,
                status: 'would_bind',
                errorMessage: null,
            };
        }
        await client.query(`RELEASE SAVEPOINT ${target.savepointName}`);
        return {
            entryId: target.entryId,
            targetCharacterProfileId: target.targetCharacterProfileId,
            before,
            triggerDefinition,
            functionDefinition,
            status: 'bound',
            errorMessage: null,
        };
    } catch (error) {
        await client.query(`ROLLBACK TO SAVEPOINT ${target.savepointName}`);
        return {
            entryId: target.entryId,
            targetCharacterProfileId: target.targetCharacterProfileId,
            before,
            triggerDefinition,
            functionDefinition,
            status: 'blocked_by_trigger',
            errorMessage: error instanceof Error ? error.message : String(error),
        };
    }
}

async function clearValkeyCaches(env: NodeJS.ProcessEnv): Promise<{
    attempted: boolean;
    backend: string;
    scannedKeys: number;
    deletedKeys: number;
    keys: string[];
}> {
    const cacheConfig = parseNodeCacheConfig(env);
    if (cacheConfig.backend !== 'valkey' || !cacheConfig.valkeyUrl) {
        return {
            attempted: false,
            backend: cacheConfig.backend,
            scannedKeys: 0,
            deletedKeys: 0,
            keys: [],
        };
    }
    const client = createClient({
        url: cacheConfig.valkeyUrl,
        socket: { connectTimeout: cacheConfig.connectTimeoutMs },
    });
    await client.connect();
    try {
        let scannedKeys = 0;
        const keysToDelete: string[] = [];
        for await (const key of client.scanIterator({ MATCH: '*', COUNT: 500 })) {
            const keyStr = String(key);
            scannedKeys += 1;
            if (/(?:catalog|wiki|idol|birthday|namecard)/i.test(keyStr)) {
                keysToDelete.push(keyStr);
            }
        }
        let deletedKeys = 0;
        if (keysToDelete.length > 0) {
            deletedKeys = await client.del(keysToDelete);
        }
        return {
            attempted: true,
            backend: 'valkey',
            scannedKeys,
            deletedKeys,
            keys: keysToDelete,
        };
    } finally {
        await client.close();
    }
}

async function main(): Promise<void> {
    const options = parseArgs(process.argv.slice(2));
    const targetEnv = await resolveTargetEnvironment();
    const databaseConfig = parseNodeDatabaseConfig(targetEnv);

    const datasetRaw = await fsp.readFile(options.datasetPath, 'utf8');
    const dataset = JSON.parse(datasetRaw) as CleanedDataset;
    if (dataset.pages.length !== 356) {
        throw new Error(`Expected 356 pages in cleaned dataset, got ${dataset.pages.length}`);
    }

    const pool = new Pool({
        connectionString: databaseConfig.connectionString,
        max: 2,
        connectionTimeoutMillis: databaseConfig.connectionTimeoutMs,
        statement_timeout: databaseConfig.statementTimeoutMs,
        idle_in_transaction_session_timeout: databaseConfig.idleInTransactionTimeoutMs,
    });

    const client = await pool.connect();
    try {
        const migrationCheck = await client.query<{ version: string }>(
            `SELECT version FROM public.ims_schema_migrations WHERE version = $1`,
            ['20261218120000_catalog_character_profile_tables']
        );
        if (migrationCheck.rows.length === 0) {
            throw new Error(
                'Migration 20261218120000_catalog_character_profile_tables has not been applied yet'
            );
        }

        // Verify all referenced object_keys are ready in s3_object_index
        const referencedKeys = [...new Set(dataset.assets.map((a) => a.object_key))];
        const s3Res = await client.query<{ logical_key: string; state: string }>(
            `SELECT logical_key, state FROM public.s3_object_index WHERE logical_key = ANY($1::text[])`,
            [referencedKeys]
        );
        const s3ReadyMap = new Map(s3Res.rows.map((r) => [r.logical_key, r.state]));
        const missingOrNotReady = referencedKeys.filter((k) => s3ReadyMap.get(k) !== 'ready');
        if (missingOrNotReady.length > 0) {
            throw new Error(
                `Found ${missingOrNotReady.length} asset object_keys not ready in s3_object_index (e.g. ${missingOrNotReady[0]})`
            );
        }

        // Load catalog profiles
        const catRes = await client.query<CatalogProfileRow>(
            `SELECT cp.id, cp.character_id, cp.project_id, p.code AS project_code,
                    cp.name_cn, cp.name_ja, cp.name_en, cp.aliases,
                    cp.representative_color, cp.birth_month, cp.birth_day,
                    cp.profile_url, cp.revision
             FROM public.catalog_character_project_profiles cp
             JOIN public.projects p ON p.id = cp.project_id
             ORDER BY cp.id`
        );
        const byProjectCode = new Map<string, CatalogProfileRow[]>();
        const byId = new Map<number, CatalogProfileRow>();
        for (const rawRow of catRes.rows) {
            const row: CatalogProfileRow = {
                ...rawRow,
                id: Number(rawRow.id),
                character_id: Number(rawRow.character_id),
                project_id: Number(rawRow.project_id),
                birth_month: rawRow.birth_month === null ? null : Number(rawRow.birth_month),
                birth_day: rawRow.birth_day === null ? null : Number(rawRow.birth_day),
                revision: Number(rawRow.revision),
            };
            byId.set(row.id, row);
            if (!byProjectCode.has(row.project_code)) {
                byProjectCode.set(row.project_code, []);
            }
            byProjectCode.get(row.project_code)!.push(row);
        }

        const bindings = new Map<string, CatalogProfileRow>();
        const seenProfileIds = new Map<number, string>();
        for (const page of dataset.pages) {
            const matched = resolveCatalogProfile(page, byProjectCode, byId);
            const pageKey = `${page.page_code}:${page.slug}`;
            if (seenProfileIds.has(matched.id)) {
                throw new Error(
                    `Duplicate catalog_character_project_profiles.id=${matched.id} bound to both ${seenProfileIds.get(matched.id)} and ${pageKey}`
                );
            }
            seenProfileIds.set(matched.id, pageKey);
            bindings.set(pageKey, matched);
        }

        const urlMap = new Map(
            dataset.catalogBackfills.profileUrls.map((u) => [`${u.page_code}:${u.slug}`, u.profile_url])
        );
        const colorRuleMap = new Map(
            dataset.catalogBackfills.representativeColorRules.map((r) => [`${r.page_code}:${r.slug}`, r])
        );

        const catalogUpdates: Array<{
            id: number;
            pageKey: string;
            nameCn: string;
            oldUrl: string | null;
            newUrl: string | null;
            oldColor: string | null;
            newColor: string | null;
            urlBackfilled: boolean;
            colorChanged: boolean;
            colorChangeReason: string | null;
        }> = [];

        for (const page of dataset.pages) {
            const pageKey = `${page.page_code}:${page.slug}`;
            const current = bindings.get(pageKey)!;
            const candidateUrl = urlMap.get(pageKey) || null;
            const newUrl = current.profile_url === null ? candidateUrl : current.profile_url;
            const urlBackfilled = current.profile_url === null && newUrl !== null;

            const colorRule = colorRuleMap.get(pageKey)!;
            let newColor = current.representative_color;
            let reason: string | null = null;

            if (colorRule.mode === 'overwrite') {
                newColor = colorRule.color;
                if (newColor !== current.representative_color) {
                    reason = `${page.page_code}_overwrite`;
                }
            } else if (
                colorRule.mode === 'fill_null' ||
                colorRule.mode === 'fill_null_and_lowercase'
            ) {
                if (current.representative_color === null && colorRule.color) {
                    newColor = colorRule.color;
                    reason = 'fill_null';
                } else if (
                    current.representative_color !== null &&
                    current.representative_color !== current.representative_color.toLowerCase()
                ) {
                    newColor = current.representative_color.toLowerCase();
                    reason = 'lowercase_hex';
                }
            } else if (colorRule.mode === 'lowercase_existing_only') {
                if (
                    current.representative_color !== null &&
                    current.representative_color !== current.representative_color.toLowerCase()
                ) {
                    newColor = current.representative_color.toLowerCase();
                    reason = 'lowercase_hex';
                }
            }

            const colorChanged = newColor !== current.representative_color;
            if (urlBackfilled || colorChanged) {
                catalogUpdates.push({
                    id: current.id,
                    pageKey,
                    nameCn: current.name_cn,
                    oldUrl: current.profile_url,
                    newUrl,
                    oldColor: current.representative_color,
                    newColor,
                    urlBackfilled,
                    colorChanged,
                    colorChangeReason: reason,
                });
            }
        }

        await client.query('BEGIN');
        try {
            const wiki22Result = await inspectAndBindWikiEntry(
                client,
                {
                    entryId: 22,
                    expectedProjectId: 2,
                    targetCharacterProfileId: bindings.get('876:ryo')!.id,
                    savepointName: 'bind_wiki_22',
                },
                options.apply
            );
            const wiki251Result = await inspectAndBindWikiEntry(
                client,
                {
                    entryId: 251,
                    expectedProjectId: 4,
                    targetCharacterProfileId: bindings.get('ml:roco')!.id,
                    savepointName: 'bind_wiki_251',
                },
                options.apply
            );

            let catalogRowsUpdated = 0;
            for (const item of catalogUpdates) {
                const res = await client.query(
                    `UPDATE public.catalog_character_project_profiles
                     SET profile_url = $1,
                         representative_color = $2,
                         revision = revision + 1,
                         updated_at = CURRENT_TIMESTAMP
                     WHERE id = $3
                       AND (profile_url IS DISTINCT FROM $1 OR representative_color IS DISTINCT FROM $2)`,
                    [item.newUrl, item.newColor, item.id]
                );
                catalogRowsUpdated += res.rowCount || 0;
            }

            // Upsert pages
            let pagesInserted = 0;
            let pagesUpdated = 0;
            for (const page of dataset.pages) {
                const pageKey = `${page.page_code}:${page.slug}`;
                const profile = bindings.get(pageKey)!;
                const res = await client.query<{ inserted: boolean }>(
                    `INSERT INTO public.catalog_character_profile_pages (
                        character_profile_id, page_code, slug, official_id,
                        name_read, name_romaji, cv_cn, accent_color, profile_color,
                        name_outline, attribute, attribute_cn, extra_links, extra_data,
                        sort_order, is_visible
                    ) VALUES (
                        $1, $2, $3, $4,
                        $5, $6, $7, $8, $9,
                        $10, $11, $12, $13::jsonb, $14::jsonb,
                        $15, $16
                    )
                    ON CONFLICT (page_code, slug) DO UPDATE SET
                        character_profile_id = EXCLUDED.character_profile_id,
                        official_id = EXCLUDED.official_id,
                        name_read = EXCLUDED.name_read,
                        name_romaji = EXCLUDED.name_romaji,
                        cv_cn = EXCLUDED.cv_cn,
                        accent_color = EXCLUDED.accent_color,
                        profile_color = EXCLUDED.profile_color,
                        name_outline = EXCLUDED.name_outline,
                        attribute = EXCLUDED.attribute,
                        attribute_cn = EXCLUDED.attribute_cn,
                        extra_links = EXCLUDED.extra_links,
                        extra_data = EXCLUDED.extra_data,
                        sort_order = EXCLUDED.sort_order,
                        is_visible = EXCLUDED.is_visible,
                        revision = public.catalog_character_profile_pages.revision + 1,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE (
                        public.catalog_character_profile_pages.character_profile_id,
                        public.catalog_character_profile_pages.official_id,
                        public.catalog_character_profile_pages.name_read,
                        public.catalog_character_profile_pages.name_romaji,
                        public.catalog_character_profile_pages.cv_cn,
                        public.catalog_character_profile_pages.accent_color,
                        public.catalog_character_profile_pages.profile_color,
                        public.catalog_character_profile_pages.name_outline,
                        public.catalog_character_profile_pages.attribute,
                        public.catalog_character_profile_pages.attribute_cn,
                        public.catalog_character_profile_pages.extra_links,
                        public.catalog_character_profile_pages.extra_data,
                        public.catalog_character_profile_pages.sort_order,
                        public.catalog_character_profile_pages.is_visible
                    ) IS DISTINCT FROM (
                        EXCLUDED.character_profile_id,
                        EXCLUDED.official_id,
                        EXCLUDED.name_read,
                        EXCLUDED.name_romaji,
                        EXCLUDED.cv_cn,
                        EXCLUDED.accent_color,
                        EXCLUDED.profile_color,
                        EXCLUDED.name_outline,
                        EXCLUDED.attribute,
                        EXCLUDED.attribute_cn,
                        EXCLUDED.extra_links,
                        EXCLUDED.extra_data,
                        EXCLUDED.sort_order,
                        EXCLUDED.is_visible
                    )
                    RETURNING (xmax = 0) AS inserted`,
                    [
                        profile.id,
                        page.page_code,
                        page.slug,
                        page.official_id,
                        page.name_read,
                        page.name_romaji,
                        page.cv_cn,
                        page.accent_color,
                        page.profile_color,
                        page.name_outline,
                        page.attribute,
                        page.attribute_cn,
                        JSON.stringify(page.extra_links),
                        JSON.stringify(page.extra_data),
                        page.sort_order,
                        page.is_visible,
                    ]
                );
                if (res.rows[0]?.inserted === true) pagesInserted += 1;
                else if (res.rows[0]?.inserted === false) pagesUpdated += 1;
            }

            const pageRowsRes = await client.query<{ id: number; page_code: string; slug: string }>(
                `SELECT id, page_code, slug FROM public.catalog_character_profile_pages`
            );
            const pageIdByKey = new Map(
                pageRowsRes.rows.map((r) => [`${r.page_code}:${r.slug}`, Number(r.id)])
            );
            const importedPageIds = dataset.pages.map((p) => pageIdByKey.get(`${p.page_code}:${p.slug}`)!);

            // Upsert facts & prune stale facts for imported pages
            let factsUpserted = 0;
            for (const fact of dataset.facts) {
                const pageId = pageIdByKey.get(`${fact.page_code}:${fact.slug}`)!;
                const res = await client.query(
                    `INSERT INTO public.catalog_character_profile_facts (
                        page_id, field_key, sort_order, value_ja, value_cn
                    ) VALUES ($1, $2, $3, $4, $5)
                    ON CONFLICT (page_id, field_key) DO UPDATE SET
                        sort_order = EXCLUDED.sort_order,
                        value_ja = EXCLUDED.value_ja,
                        value_cn = EXCLUDED.value_cn
                    WHERE (
                        public.catalog_character_profile_facts.sort_order,
                        public.catalog_character_profile_facts.value_ja,
                        public.catalog_character_profile_facts.value_cn
                    ) IS DISTINCT FROM (
                        EXCLUDED.sort_order,
                        EXCLUDED.value_ja,
                        EXCLUDED.value_cn
                    )`,
                    [pageId, fact.field_key, fact.sort_order, fact.value_ja, fact.value_cn]
                );
                factsUpserted += res.rowCount || 0;
            }
            const factKeysForPages = dataset.facts.map((f) => [
                pageIdByKey.get(`${f.page_code}:${f.slug}`)!,
                f.field_key,
            ]);
            const staleFactsDeleted = await client.query(
                `DELETE FROM public.catalog_character_profile_facts f
                 WHERE f.page_id = ANY($1::bigint[])
                   AND NOT EXISTS (
                       SELECT 1 FROM unnest($2::bigint[], $3::text[]) AS keep(page_id, field_key)
                       WHERE keep.page_id = f.page_id AND keep.field_key = f.field_key
                   )`,
                [
                    importedPageIds,
                    factKeysForPages.map((k) => k[0]),
                    factKeysForPages.map((k) => k[1]),
                ]
            );

            // Upsert texts & prune stale texts for imported pages
            let textsUpserted = 0;
            for (const text of dataset.texts) {
                const pageId = pageIdByKey.get(`${text.page_code}:${text.slug}`)!;
                const res = await client.query(
                    `INSERT INTO public.catalog_character_profile_texts (
                        page_id, text_type, text_key, sort_order,
                        title_ja, title_cn, body_ja, body_cn
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    ON CONFLICT (page_id, text_type, sort_order, text_key) DO UPDATE SET
                        title_ja = EXCLUDED.title_ja,
                        title_cn = EXCLUDED.title_cn,
                        body_ja = EXCLUDED.body_ja,
                        body_cn = EXCLUDED.body_cn
                    WHERE (
                        public.catalog_character_profile_texts.title_ja,
                        public.catalog_character_profile_texts.title_cn,
                        public.catalog_character_profile_texts.body_ja,
                        public.catalog_character_profile_texts.body_cn
                    ) IS DISTINCT FROM (
                        EXCLUDED.title_ja,
                        EXCLUDED.title_cn,
                        EXCLUDED.body_ja,
                        EXCLUDED.body_cn
                    )`,
                    [
                        pageId,
                        text.text_type,
                        text.text_key,
                        text.sort_order,
                        text.title_ja,
                        text.title_cn,
                        text.body_ja,
                        text.body_cn,
                    ]
                );
                textsUpserted += res.rowCount || 0;
            }
            const textKeysForPages = dataset.texts.map((t) => [
                pageIdByKey.get(`${t.page_code}:${t.slug}`)!,
                t.text_type,
                t.sort_order,
                t.text_key,
            ]);
            const staleTextsDeleted = await client.query(
                `DELETE FROM public.catalog_character_profile_texts t
                 WHERE t.page_id = ANY($1::bigint[])
                   AND NOT EXISTS (
                       SELECT 1 FROM unnest($2::bigint[], $3::text[], $4::int[], $5::text[])
                           AS keep(page_id, text_type, sort_order, text_key)
                       WHERE keep.page_id = t.page_id
                         AND keep.text_type = t.text_type
                         AND keep.sort_order = t.sort_order
                         AND keep.text_key = t.text_key
                   )`,
                [
                    importedPageIds,
                    textKeysForPages.map((k) => k[0]),
                    textKeysForPages.map((k) => k[1]),
                    textKeysForPages.map((k) => k[2]),
                    textKeysForPages.map((k) => k[3]),
                ]
            );

            // Upsert assets & prune stale assets for imported pages
            let assetsUpserted = 0;
            for (const asset of dataset.assets) {
                const pageId = pageIdByKey.get(`${asset.page_code}:${asset.slug}`)!;
                const res = await client.query(
                    `INSERT INTO public.catalog_character_profile_assets (
                        page_id, asset_type, asset_key, sort_order,
                        label_ja, label_cn, object_key
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
                    ON CONFLICT (page_id, asset_type, sort_order, asset_key) DO UPDATE SET
                        label_ja = EXCLUDED.label_ja,
                        label_cn = EXCLUDED.label_cn,
                        object_key = EXCLUDED.object_key
                    WHERE (
                        public.catalog_character_profile_assets.label_ja,
                        public.catalog_character_profile_assets.label_cn,
                        public.catalog_character_profile_assets.object_key
                    ) IS DISTINCT FROM (
                        EXCLUDED.label_ja,
                        EXCLUDED.label_cn,
                        EXCLUDED.object_key
                    )`,
                    [
                        pageId,
                        asset.asset_type,
                        asset.asset_key,
                        asset.sort_order,
                        asset.label_ja,
                        asset.label_cn,
                        asset.object_key,
                    ]
                );
                assetsUpserted += res.rowCount || 0;
            }
            const assetKeysForPages = dataset.assets.map((a) => [
                pageIdByKey.get(`${a.page_code}:${a.slug}`)!,
                a.asset_type,
                a.sort_order,
                a.asset_key,
            ]);
            const staleAssetsDeleted = await client.query(
                `DELETE FROM public.catalog_character_profile_assets a
                 WHERE a.page_id = ANY($1::bigint[])
                   AND NOT EXISTS (
                       SELECT 1 FROM unnest($2::bigint[], $3::text[], $4::int[], $5::text[])
                           AS keep(page_id, asset_type, sort_order, asset_key)
                       WHERE keep.page_id = a.page_id
                         AND keep.asset_type = a.asset_type
                         AND keep.sort_order = a.sort_order
                         AND keep.asset_key = a.asset_key
                   )`,
                [
                    importedPageIds,
                    assetKeysForPages.map((k) => k[0]),
                    assetKeysForPages.map((k) => k[1]),
                    assetKeysForPages.map((k) => k[2]),
                    assetKeysForPages.map((k) => k[3]),
                ]
            );

            // In-transaction verification counts
            const verifyCountsRes = await client.query<{
                pages_total: string;
                facts_total: string;
                texts_total: string;
                assets_total: string;
                null_fk: string;
            }>(
                `SELECT
                    (SELECT count(*) FROM public.catalog_character_profile_pages) AS pages_total,
                    (SELECT count(*) FROM public.catalog_character_profile_facts) AS facts_total,
                    (SELECT count(*) FROM public.catalog_character_profile_texts) AS texts_total,
                    (SELECT count(*) FROM public.catalog_character_profile_assets) AS assets_total,
                    (SELECT count(*) FROM public.catalog_character_profile_pages WHERE character_profile_id IS NULL) AS null_fk`
            );

            if (options.apply) {
                await client.query('COMMIT');
            } else {
                await client.query('ROLLBACK');
            }

            const valkeyResult = options.apply
                ? await clearValkeyCaches(targetEnv)
                : { attempted: false, backend: 'dry-run', scannedKeys: 0, deletedKeys: 0, keys: [] };

            const urlBackfilledCount = catalogUpdates.filter((u) => u.urlBackfilled).length;
            const colorChangedList = catalogUpdates.filter((u) => u.colorChanged);
            const colorChangedByPageCode: Record<string, number> = {};
            for (const c of colorChangedList) {
                const code = c.pageKey.split(':')[0];
                colorChangedByPageCode[code] = (colorChangedByPageCode[code] || 0) + 1;
            }

            const report = {
                generatedAt: new Date().toISOString(),
                mode: options.apply ? 'apply' : 'dry-run',
                bindingSummary: {
                    totalPages: dataset.pages.length,
                    boundPages: bindings.size,
                    unmatchedPages: 0,
                    duplicateProfileBindings: 0,
                    specialBindings: {
                        '876:ryo': bindings.get('876:ryo')?.id,
                        'gk:kotone': bindings.get('gk:kotone')?.id,
                        'sc:luca': bindings.get('sc:luca')?.id,
                        'ml:emily': bindings.get('ml:emily')?.id,
                        'ml:roco': bindings.get('ml:roco')?.id,
                        'sdm:ryo': bindings.get('sdm:ryo')?.id,
                    },
                },
                wikiEntry22: wiki22Result,
                wikiEntry251: wiki251Result,
                catalogBackfills: {
                    profileUrlCandidates: dataset.catalogBackfills.profileUrls.length,
                    profileUrlBackfilledCount: urlBackfilledCount,
                    representativeColorChangedCount: colorChangedList.length,
                    representativeColorChangedByPageCode: colorChangedByPageCode,
                    catalogRowsUpdatedWithRevisionBump: catalogRowsUpdated,
                    colorChanges: colorChangedList.map((c) => ({
                        id: c.id,
                        pageKey: c.pageKey,
                        nameCn: c.nameCn,
                        oldColor: c.oldColor,
                        newColor: c.newColor,
                        reason: c.colorChangeReason,
                    })),
                },
                extensionTables: {
                    pagesInserted,
                    pagesUpdated,
                    factsMutated: factsUpserted,
                    staleFactsDeleted: staleFactsDeleted.rowCount || 0,
                    textsMutated: textsUpserted,
                    staleTextsDeleted: staleTextsDeleted.rowCount || 0,
                    assetsMutated: assetsUpserted,
                    staleAssetsDeleted: staleAssetsDeleted.rowCount || 0,
                    inTransactionTotals: {
                        pages: Number(verifyCountsRes.rows[0].pages_total),
                        facts: Number(verifyCountsRes.rows[0].facts_total),
                        texts: Number(verifyCountsRes.rows[0].texts_total),
                        assets: Number(verifyCountsRes.rows[0].assets_total),
                        nullFk: Number(verifyCountsRes.rows[0].null_fk),
                    },
                },
                valkeyCache: valkeyResult,
            };

            await fsp.mkdir(path.dirname(options.reportPath), { recursive: true });
            await fsp.writeFile(
                options.reportPath,
                `${JSON.stringify(report, null, 2)}\n`,
                'utf8'
            );

            process.stdout.write(
                `${JSON.stringify(
                    {
                        ...report,
                        wikiEntry22: {
                            ...report.wikiEntry22,
                            triggerDefinition: report.wikiEntry22.triggerDefinition
                                ? '(captured in reconciliation-report.json)'
                                : null,
                            functionDefinition: report.wikiEntry22.functionDefinition
                                ? '(captured in reconciliation-report.json)'
                                : null,
                        },
                        wikiEntry251: {
                            ...report.wikiEntry251,
                            triggerDefinition: report.wikiEntry251.triggerDefinition
                                ? '(captured in reconciliation-report.json)'
                                : null,
                            functionDefinition: report.wikiEntry251.functionDefinition
                                ? '(captured in reconciliation-report.json)'
                                : null,
                        },
                        catalogBackfills: {
                            ...report.catalogBackfills,
                            colorChangesCount: report.catalogBackfills.colorChanges.length,
                            colorChanges: report.catalogBackfills.colorChanges.slice(0, 10),
                        },
                    },
                    null,
                    2
                )}\n`
            );
        } catch (err) {
            await client.query('ROLLBACK').catch(() => undefined);
            throw err;
        }
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : String(error));
    process.exitCode = 1;
});
