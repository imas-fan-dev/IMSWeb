import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const WORKSPACE_ROOT = path.resolve(REPO_ROOT, '..');

const require = createRequire(path.join(REPO_ROOT, 'apps/api/package.json'));
const yauzl = require('yauzl');

const DEFAULT_SOURCE_REPO = path.join(WORKSPACE_ROOT, 'idol-profile-repo');
const DEFAULT_IMAGES_ZIP = path.join(WORKSPACE_ROOT, 'idol-profile-images-20261214.zip');
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'data/idol-profile');

const GK_FIELD_MAP = {
    field_0: 'age',
    field_1: 'blood_type',
    field_2: 'birthday',
    field_3: 'zodiac',
    field_4: 'height',
    field_5: 'weight',
    field_6: 'three_sizes',
    field_7: 'dominant_hand',
    field_8: 'birthplace',
    field_9: 'hobby',
    field_10: 'skill',
};

const EXCLUDED_FACT_KEYS = new Set(['birthday', 'birthday_month']);

const STATIC_CN_FIELD_MAP = {
    '年龄': 'age',
    '身高': 'height',
    '体重': 'weight',
    '生日': 'birthday',
    '星座': 'zodiac',
    '血型': 'blood_type',
    '三围': 'three_sizes',
    '出身地': 'birthplace',
    '惯用手': 'dominant_hand',
    '兴趣': 'hobby',
    '爱好': 'hobby',
    '特长': 'skill',
    '喜欢的东西': 'favorite',
    '官方资料': 'official_note',
};

const OFFICIAL_CN_REPLACEMENTS = {
    gk: [['琴音', '言音']],
    sc: [['路加', '琉花']],
};

// 闪耀色彩的组合只写在素材目录名里（/images/sc/idol/<组合>/<偶像>/…）
const SC_UNIT_BY_ASSET_SLUG = {
    ill: 'illumination STARS',
    ant: "L'Antica",
    hok: '放课后 Climax Girls',
    als: 'ALSTROEMERIA',
    str: 'Straylight',
    noc: 'noctchill',
    shh: 'SHHis',
    com: 'CoMETIK',
};

function parseArgs(argv) {
    const opts = {
        sourceRepo: DEFAULT_SOURCE_REPO,
        imagesZip: DEFAULT_IMAGES_ZIP,
        outDir: DEFAULT_OUT_DIR,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--source-repo' && argv[i + 1]) opts.sourceRepo = path.resolve(argv[++i]);
        else if (arg === '--images-zip' && argv[i + 1]) opts.imagesZip = path.resolve(argv[++i]);
        else if (arg === '--out-dir' && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
        else if (arg === '--help' || arg === '-h') {
            process.stdout.write(
                'Usage: node scripts/idol-profile/clean-source-data.mjs [--source-repo DIR] [--images-zip FILE] [--out-dir DIR]\n'
            );
            process.exit(0);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return opts;
}

function normalizeHexColor(value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) return null;
    if (!/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
        throw new Error(`Invalid hex color: ${trimmed}`);
    }
    return trimmed.toLowerCase();
}

function cleanText(value, { pageCode = '', isCn = false, stats, statKey = 'unknown' } = {}) {
    if (value === null || value === undefined) return null;
    let text = String(value);
    const backslashMatches = text.match(/\\N/g);
    if (backslashMatches) {
        stats.literalBackslashN += backslashMatches.length;
        stats.literalBackslashNBySource[statKey] =
            (stats.literalBackslashNBySource[statKey] || 0) + backslashMatches.length;
        text = text.replace(/\\N/g, '\n');
    }
    if (isCn && OFFICIAL_CN_REPLACEMENTS[pageCode]) {
        for (const [oldName, newName] of OFFICIAL_CN_REPLACEMENTS[pageCode]) {
            if (text.includes(oldName)) {
                stats.officialCnPatches.push({
                    pageCode,
                    field: statKey,
                    before: oldName,
                    after: newName,
                });
                text = text.split(oldName).join(newName);
            }
        }
    }
    return text;
}

function parseSqlInserts(sqlText) {
    const tables = new Map();
    const pattern = /^INSERT INTO\s+(\w+)\s*\(([^)]+)\)\s*VALUES\s*\(/gm;
    let match;
    while ((match = pattern.exec(sqlText)) !== null) {
        const table = match[1];
        if (table === 'archive_meta') continue;
        const cols = match[2].split(',').map((c) => c.trim());
        let i = match.index + match[0].length;
        const n = sqlText.length;
        const vals = [];

        while (i < n) {
            while (i < n && /\s/.test(sqlText[i])) i += 1;
            if (
                i < n &&
                (sqlText[i] === "'" ||
                    ((sqlText[i] === 'E' || sqlText[i] === 'e') && sqlText[i + 1] === "'"))
            ) {
                let isEscaped = false;
                if (sqlText[i] === 'E' || sqlText[i] === 'e') {
                    isEscaped = true;
                    i += 1;
                }
                i += 1;
                let buf = '';
                while (i < n) {
                    const ch = sqlText[i];
                    if (isEscaped && ch === '\\' && i + 1 < n) {
                        const nxt = sqlText[i + 1];
                        if (nxt === 'n') buf += '\n';
                        else if (nxt === 'r') buf += '\r';
                        else if (nxt === 't') buf += '\t';
                        else buf += nxt;
                        i += 2;
                    } else if (ch === "'" && sqlText[i + 1] === "'") {
                        buf += "'";
                        i += 2;
                    } else if (ch === "'") {
                        i += 1;
                        break;
                    } else {
                        buf += ch;
                        i += 1;
                    }
                }
                vals.push(buf);
            } else {
                const start = i;
                while (i < n && sqlText[i] !== ',' && sqlText[i] !== ')') i += 1;
                const tok = sqlText.slice(start, i).trim();
                if (tok.toUpperCase() === 'NULL') vals.push(null);
                else if (/^-?\d+$/.test(tok)) vals.push(Number(tok));
                else vals.push(tok);
            }
            while (i < n && /\s/.test(sqlText[i])) i += 1;
            if (i < n && sqlText[i] === ',') {
                i += 1;
            } else if (i < n && sqlText[i] === ')') {
                i += 1;
                break;
            }
        }
        if (vals.length !== cols.length) {
            throw new Error(`SQL column count mismatch in ${table}: expected ${cols.length}, got ${vals.length}`);
        }
        const row = {};
        for (let c = 0; c < cols.length; c += 1) {
            row[cols[c]] = vals[c];
        }
        if (!tables.has(table)) tables.set(table, []);
        tables.get(table).push(row);
        pattern.lastIndex = i;
    }
    return tables;
}

function detectContentType(zipPath, buffer) {
    if (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
        return 'image/webp';
    }
    if (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
        return 'image/png';
    }
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return 'image/jpeg';
    }
    if (buffer.subarray(0, 6).toString('ascii').startsWith('GIF8')) {
        return 'image/gif';
    }
    const ext = path.posix.extname(zipPath).toLowerCase();
    if (ext === '.svg') {
        const prefix = buffer.subarray(0, Math.min(buffer.length, 512)).toString('utf8').trimStart();
        if (/^<svg[\s>]/i.test(prefix) || /^<\?xml[\s\S]*?<svg[\s>]/i.test(prefix)) {
            return 'image/svg+xml';
        }
    }
    throw new Error(`Unexpected or invalid image content for ${zipPath}`);
}

function readZipManifest(zipFilePath) {
    return new Promise((resolve, reject) => {
        yauzl.open(zipFilePath, { lazyEntries: true }, (openErr, zipfile) => {
            if (openErr) return reject(openErr);
            const entries = [];
            zipfile.readEntry();
            zipfile.on('entry', (entry) => {
                if (/\/$/.test(entry.fileName)) {
                    zipfile.readEntry();
                    return;
                }
                if (!entry.fileName.startsWith('images/')) {
                    return reject(new Error(`Unexpected zip path outside images/: ${entry.fileName}`));
                }
                zipfile.openReadStream(entry, (streamErr, readStream) => {
                    if (streamErr) return reject(streamErr);
                    const chunks = [];
                    readStream.on('data', (chunk) => chunks.push(chunk));
                    readStream.on('error', reject);
                    readStream.on('end', () => {
                        try {
                            const body = Buffer.concat(chunks);
                            const sha256 = crypto.createHash('sha256').update(body).digest('hex');
                            const objectKey = `idol-profiles/${entry.fileName.slice('images/'.length)}`;
                            const contentType = detectContentType(entry.fileName, body);
                            entries.push({
                                zipPath: entry.fileName,
                                objectKey,
                                contentType,
                                size: body.byteLength,
                                sha256,
                            });
                            zipfile.readEntry();
                        } catch (err) {
                            reject(err);
                        }
                    });
                });
            });
            zipfile.on('end', () => {
                entries.sort((a, b) => a.zipPath.localeCompare(b.zipPath));
                resolve(entries);
            });
            zipfile.on('error', reject);
        });
    });
}

function evaluateBrowserGlobal(filePath, globalProp) {
    const code = fs.readFileSync(filePath, 'utf8');
    const context = { window: {} };
    vm.runInNewContext(code, context, { filename: filePath });
    if (!context.window[globalProp]) {
        throw new Error(`Expected window.${globalProp} in ${filePath}`);
    }
    return context.window[globalProp];
}

function extractChibiLines765(filePath) {
    const code = fs.readFileSync(filePath, 'utf8');
    const match = code.match(/const CHIBI_LINES_765 = (\{[\s\S]*?\n\});/);
    if (!match) throw new Error(`Could not locate CHIBI_LINES_765 in ${filePath}`);
    return vm.runInNewContext(`(${match[1]})`, {}, { filename: filePath });
}

function resolveAssetObjectKey(sourcePath, manifestByZipPath, stats) {
    const rel = String(sourcePath || '').replace(/^\/+/, '');
    if (!rel.startsWith('images/')) {
        throw new Error(`Asset path does not start with /images/: ${sourcePath}`);
    }
    const dotWebp = `${rel}.webp`;
    if (manifestByZipPath.has(dotWebp)) {
        stats.dotWebpMatches += 1;
        return manifestByZipPath.get(dotWebp).objectKey;
    }
    if (manifestByZipPath.has(rel)) {
        stats.exactMatches += 1;
        return manifestByZipPath.get(rel).objectKey;
    }
    const stemWebp = rel.replace(/\.(png|jpe?g)$/i, '.webp');
    if (stemWebp !== rel && manifestByZipPath.has(stemWebp)) {
        stats.stemWebpMatches += 1;
        return manifestByZipPath.get(stemWebp).objectKey;
    }
    stats.missing.push(sourcePath);
    throw new Error(`Missing image in zip for asset path: ${sourcePath}`);
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    const seedSqlPath = path.join(options.sourceRepo, 'idol_data/seed.pg.sql');
    const registryPath = path.join(options.sourceRepo, 'registry/profiles.json');
    const data876Path = path.join(options.sourceRepo, 'web/876/data.js');
    const data961Path = path.join(options.sourceRepo, 'web/961/data.js');
    const app765Path = path.join(options.sourceRepo, 'web/765/app.js');

    const [seedSql, registryRaw, manifestEntries] = await Promise.all([
        fsp.readFile(seedSqlPath, 'utf8'),
        fsp.readFile(registryPath, 'utf8'),
        readZipManifest(options.imagesZip),
    ]);

    const manifestByZipPath = new Map(manifestEntries.map((entry) => [entry.zipPath, entry]));
    const manifestByObjectKey = new Map(manifestEntries.map((entry) => [entry.objectKey, entry]));
    const sqlTables = parseSqlInserts(seedSql);
    const registry = JSON.parse(registryRaw);
    const idols876 = evaluateBrowserGlobal(data876Path, 'IDOLS_876');
    const idols961 = evaluateBrowserGlobal(data961Path, 'IDOLS_961');
    const chibiLines765 = extractChibiLines765(app765Path);

    const textStats = {
        literalBackslashN: 0,
        literalBackslashNBySource: {},
        officialCnPatches: [],
    };
    const imageStats = {
        exactMatches: 0,
        dotWebpMatches: 0,
        stemWebpMatches: 0,
        missing: [],
    };
    const removedBirthdays = {
        total: 0,
        bySource: {},
    };

    const profileFields = sqlTables.get('profile_fields') || [];
    const fieldOrderMap = new Map();
    for (const pf of profileFields) {
        let semanticKey = pf.field_key;
        if (pf.franchise_id === 'gk') {
            semanticKey = GK_FIELD_MAP[pf.field_key] || pf.field_key;
        }
        fieldOrderMap.set(`${pf.franchise_id}:${semanticKey}`, pf.sort_order);
    }

    const idols = sqlTables.get('idols') || [];
    const idolProfiles = sqlTables.get('idol_profiles') || [];
    const idolTexts = sqlTables.get('idol_texts') || [];
    const idolAssets = sqlTables.get('idol_assets') || [];
    const idolLinks = sqlTables.get('idol_links') || [];

    // 源数据库里灰姑娘和闪耀色彩没有分组，灰姑娘三色取自 registry，闪耀色彩组合取自素材目录
    const groupByIdol = new Map();
    for (const [slug, type] of Object.entries(registry.cg_idol_types || {})) {
        if (!slug.startsWith('_')) groupByIdol.set(`cg:${slug}`, type);
    }
    for (const asset of idolAssets) {
        const unit = /^\/images\/sc\/idol\/([^/]+)\//.exec(asset.path || '')?.[1];
        if (asset.franchise_id === 'sc' && SC_UNIT_BY_ASSET_SLUG[unit]) {
            groupByIdol.set(`sc:${asset.idol_id}`, SC_UNIT_BY_ASSET_SLUG[unit]);
        }
    }

    const linksByIdol = new Map();
    for (const link of idolLinks) {
        const key = `${link.franchise_id}:${link.idol_id}`;
        if (!linksByIdol.has(key)) linksByIdol.set(key, []);
        linksByIdol.get(key).push(link);
    }

    const pages = [];
    const facts = [];
    const texts = [];
    const assets = [];
    const profileUrlBackfills = [];
    const representativeColorRules = [];
    const mlIdolBySlug = new Map();

    for (const idol of idols) {
        const pageCode = idol.franchise_id;
        const slug = idol.idol_id;
        const key = `${pageCode}:${slug}`;
        const rawLinks = linksByIdol.get(key) || [];
        const moegirlLink = rawLinks.find((l) => l.link_type === 'moegirl');
        const extraLinks = rawLinks
            .filter((l) => l.link_type !== 'moegirl')
            .map((l) => ({
                link_type: l.link_type,
                label: l.label || l.link_type,
                url: l.url,
            }));

        const cleanedNameCn = cleanText(idol.name_cn, {
            pageCode,
            isCn: true,
            stats: textStats,
            statKey: `idols.${pageCode}.name_cn`,
        });

        const pageRecord = {
            page_code: pageCode,
            slug,
            official_id: idol.official_id ?? null,
            name_read: idol.name_read || null,
            name_romaji: idol.name_romaji || null,
            cv_cn: cleanText(idol.cv_cn, {
                pageCode,
                isCn: true,
                stats: textStats,
                statKey: `idols.${pageCode}.cv_cn`,
            }) || null,
            accent_color: normalizeHexColor(idol.accent_color),
            profile_color: normalizeHexColor(idol.profile_color),
            name_outline: Boolean(idol.name_outline),
            attribute: idol.category || groupByIdol.get(key) || null,
            attribute_cn: cleanText(idol.category_cn, {
                pageCode,
                isCn: true,
                stats: textStats,
                statKey: `idols.${pageCode}.category_cn`,
            }) || groupByIdol.get(key) || null,
            extra_links: extraLinks,
            extra_data: {},
            sort_order: idol.sort_order,
            is_visible: true,
            match_hints: {
                name_ja: idol.name,
                name_cn: cleanedNameCn,
                raw_name_cn: idol.name_cn,
                cv_ja: idol.cv || null,
            },
        };
        pages.push(pageRecord);
        if (pageCode === 'ml') {
            mlIdolBySlug.set(slug, { idol, pageRecord, moegirlUrl: moegirlLink?.url || null });
        }

        if (moegirlLink?.url) {
            profileUrlBackfills.push({
                page_code: pageCode,
                slug,
                profile_url: moegirlLink.url,
            });
        }

        const sourceColor = normalizeHexColor(idol.color);
        if (pageCode === 'cg') {
            representativeColorRules.push({
                page_code: pageCode,
                slug,
                mode: 'overwrite',
                color: sourceColor,
            });
        } else if (pageCode === 'gk' && slug === 'kanae') {
            representativeColorRules.push({
                page_code: pageCode,
                slug,
                mode: 'fill_null',
                color: '#008969',
            });
        } else if (pageCode === 'ml' && slug === 'emily') {
            representativeColorRules.push({
                page_code: pageCode,
                slug,
                mode: 'fill_null_and_lowercase',
                color: '#554171',
            });
        } else if (pageCode === 'sdm' && slug === 'ryo') {
            representativeColorRules.push({
                page_code: pageCode,
                slug,
                mode: 'fill_null_and_lowercase',
                color: '#70d551',
            });
        } else if (pageCode === 'sc' && slug === 'luca') {
            representativeColorRules.push({
                page_code: pageCode,
                slug,
                mode: 'overwrite',
                color: '#24130d',
            });
        } else {
            representativeColorRules.push({
                page_code: pageCode,
                slug,
                mode: 'lowercase_existing_only',
                color: null,
            });
        }
    }

    for (const row of idolProfiles) {
        const pageCode = row.franchise_id;
        const slug = row.idol_id;
        let fieldKey = row.field_key;
        if (pageCode === 'gk') {
            if (!GK_FIELD_MAP[fieldKey]) {
                throw new Error(`Unmapped gk field key: ${fieldKey}`);
            }
            fieldKey = GK_FIELD_MAP[fieldKey];
        }
        if (EXCLUDED_FACT_KEYS.has(fieldKey)) {
            removedBirthdays.total += 1;
            const bKey = `${pageCode}:${row.field_key}`;
            removedBirthdays.bySource[bKey] = (removedBirthdays.bySource[bKey] || 0) + 1;
            continue;
        }
        facts.push({
            page_code: pageCode,
            slug,
            field_key: fieldKey,
            sort_order: fieldOrderMap.get(`${pageCode}:${fieldKey}`) ?? 0,
            value_ja: cleanText(row.value, {
                pageCode,
                isCn: false,
                stats: textStats,
                statKey: `idol_profiles.${pageCode}.value`,
            }),
            value_cn: cleanText(row.value_cn, {
                pageCode,
                isCn: true,
                stats: textStats,
                statKey: `idol_profiles.${pageCode}.value_cn`,
            }),
        });
    }

    for (const row of idolTexts) {
        const pageCode = row.franchise_id;
        texts.push({
            page_code: pageCode,
            slug: row.idol_id,
            text_type: row.text_type,
            text_key: row.text_id || '',
            sort_order: row.sort_order ?? 0,
            title_ja: cleanText(row.title, {
                pageCode,
                isCn: false,
                stats: textStats,
                statKey: `idol_texts.${pageCode}.title`,
            }),
            title_cn: cleanText(row.title_cn, {
                pageCode,
                isCn: true,
                stats: textStats,
                statKey: `idol_texts.${pageCode}.title_cn`,
            }),
            body_ja: cleanText(row.body, {
                pageCode,
                isCn: false,
                stats: textStats,
                statKey: `idol_texts.${pageCode}.body`,
            }),
            body_cn: cleanText(row.body_cn, {
                pageCode,
                isCn: true,
                stats: textStats,
                statKey: `idol_texts.${pageCode}.body_cn`,
            }),
        });
    }

    for (const row of idolAssets) {
        const pageCode = row.franchise_id;
        const objectKey = resolveAssetObjectKey(row.path, manifestByZipPath, imageStats);
        assets.push({
            page_code: pageCode,
            slug: row.idol_id,
            asset_type: row.asset_type,
            asset_key: row.asset_id || '',
            sort_order: row.sort_order ?? 0,
            label_ja: cleanText(row.label, {
                pageCode,
                isCn: false,
                stats: textStats,
                statKey: `idol_assets.${pageCode}.label`,
            }),
            label_cn: cleanText(row.label_cn, {
                pageCode,
                isCn: true,
                stats: textStats,
                statKey: `idol_assets.${pageCode}.label_cn`,
            }),
            source_path: row.path,
            object_key: objectKey,
        });
    }

    // Add 765 (13 pages)
    const allstars765 = registry.allstars_765?.members || [];
    const chibiSlots = ['morning', 'day', 'evening', 'night', 'poke'];
    const assetSpecs765 = [
        ['portrait', 1],
        ['thumb', 2],
        ['icon', 3],
        ['photo', 4],
        ['chibi', 5],
        ['letter', 6],
        ['anime', 7],
    ];
    for (let idx = 0; idx < allstars765.length; idx += 1) {
        const member = allstars765[idx];
        const slug = member.idol_id;
        const mlRef = mlIdolBySlug.get(slug);
        if (!mlRef) throw new Error(`Missing ML base idol for 765:${slug}`);
        const number765 = idx + 1;

        pages.push({
            page_code: '765',
            slug,
            official_id: number765,
            name_read: mlRef.pageRecord.name_read,
            name_romaji: mlRef.pageRecord.name_romaji,
            cv_cn: mlRef.pageRecord.cv_cn,
            accent_color: null,
            profile_color: normalizeHexColor(member.color),
            name_outline: false,
            attribute: null,
            attribute_cn: null,
            extra_links: [],
            extra_data: {
                number_765: number765,
                ml_slug: slug,
            },
            sort_order: number765,
            is_visible: true,
            match_hints: {
                name_ja: mlRef.idol.name,
                name_cn: mlRef.idol.name_cn,
                raw_name_cn: mlRef.idol.name_cn,
                cv_ja: mlRef.idol.cv || null,
            },
        });

        if (mlRef.moegirlUrl) {
            profileUrlBackfills.push({
                page_code: '765',
                slug,
                profile_url: mlRef.moegirlUrl,
            });
        }
        representativeColorRules.push({
            page_code: '765',
            slug,
            mode: 'lowercase_existing_only',
            color: null,
        });

        const lines = chibiLines765[slug];
        if (!lines) throw new Error(`Missing CHIBI_LINES_765 for ${slug}`);
        for (let slotIdx = 0; slotIdx < chibiSlots.length; slotIdx += 1) {
            const slot = chibiSlots[slotIdx];
            const pair = lines[slot];
            if (!Array.isArray(pair) || pair.length !== 2) {
                throw new Error(`Invalid CHIBI_LINES_765 entry for ${slug}.${slot}`);
            }
            texts.push({
                page_code: '765',
                slug,
                text_type: 'chibi_line',
                text_key: slot,
                sort_order: slotIdx,
                title_ja: null,
                title_cn: null,
                body_ja: cleanText(pair[1], {
                    pageCode: '765',
                    isCn: false,
                    stats: textStats,
                    statKey: '765.chibi_line.ja',
                }),
                body_cn: cleanText(pair[0], {
                    pageCode: '765',
                    isCn: true,
                    stats: textStats,
                    statKey: '765.chibi_line.cn',
                }),
            });
        }

        for (const [assetType, sortOrder] of assetSpecs765) {
            const srcPath = `/images/765/${slug}/${assetType}.webp`;
            const objectKey = resolveAssetObjectKey(srcPath, manifestByZipPath, imageStats);
            assets.push({
                page_code: '765',
                slug,
                asset_type: assetType,
                asset_key: '',
                sort_order: sortOrder,
                label_ja: null,
                label_cn: null,
                source_path: srcPath,
                object_key: objectKey,
            });
        }
    }

    // Add 876 (3 pages) & 961 (4 pages)
    const staticProfiles = registry.static_profiles || [];
    for (const reg of staticProfiles) {
        const pageCode = reg.page;
        const slug = reg.idol_id;
        if (pageCode === '876') {
            const data = idols876[slug];
            if (!data) throw new Error(`Missing IDOLS_876.${slug}`);
            const topScreenObjectKey = resolveAssetObjectKey(data.topScreen, manifestByZipPath, imageStats);
            const extraData = {
                shots: data.shots,
                top_screen_object_key: topScreenObjectKey,
            };
            if (data.later) {
                extraData.later = {
                    sdm_slug: data.later.sdmId,
                    image_object_keys: data.later.images.map((imgPath) =>
                        resolveAssetObjectKey(imgPath, manifestByZipPath, imageStats)
                    ),
                    quote_ja: cleanText(data.later.quote.jp, {
                        pageCode: '876',
                        isCn: false,
                        stats: textStats,
                        statKey: '876.later.quote.jp',
                    }),
                    quote_cn: cleanText(data.later.quote.cn, {
                        pageCode: '876',
                        isCn: true,
                        stats: textStats,
                        statKey: '876.later.quote.cn',
                    }),
                };
            }

            pages.push({
                page_code: '876',
                slug,
                official_id: null,
                name_read: data.read,
                name_romaji: data.romaji,
                cv_cn: data.cv.cn,
                accent_color: null,
                profile_color: normalizeHexColor(data.color),
                name_outline: false,
                attribute: reg.group_label || 'Dearly Stars',
                attribute_cn: reg.group_label || 'Dearly Stars',
                extra_links: [],
                extra_data: extraData,
                sort_order: data.order,
                is_visible: true,
                match_hints: {
                    name_ja: data.name.jp,
                    name_cn: data.name.cn,
                    raw_name_cn: data.name.cn,
                    cv_ja: data.cv.jp,
                },
            });

            if (data.moegirl) {
                profileUrlBackfills.push({
                    page_code: '876',
                    slug,
                    profile_url: data.moegirl,
                });
            }
            representativeColorRules.push({
                page_code: '876',
                slug,
                mode: 'lowercase_existing_only',
                color: null,
            });

            for (let fIdx = 0; fIdx < data.profile.length; fIdx += 1) {
                const [cnLabel, val] = data.profile[fIdx];
                const fieldKey = STATIC_CN_FIELD_MAP[cnLabel];
                if (!fieldKey) throw new Error(`Unmapped 876 field label: ${cnLabel}`);
                if (EXCLUDED_FACT_KEYS.has(fieldKey)) {
                    removedBirthdays.total += 1;
                    const bKey = `876:${fieldKey}`;
                    removedBirthdays.bySource[bKey] = (removedBirthdays.bySource[bKey] || 0) + 1;
                    continue;
                }
                facts.push({
                    page_code: '876',
                    slug,
                    field_key: fieldKey,
                    sort_order: fIdx + 1,
                    value_ja: val.jp,
                    value_cn: val.cn,
                });
            }

            texts.push({
                page_code: '876',
                slug,
                text_type: 'catchphrase',
                text_key: 'appeal',
                sort_order: 0,
                title_ja: null,
                title_cn: null,
                body_ja: data.appeal.jp,
                body_cn: data.appeal.cn,
            });
            texts.push({
                page_code: '876',
                slug,
                text_type: 'introduction',
                text_key: 'quote',
                sort_order: 0,
                title_ja: null,
                title_cn: null,
                body_ja: data.quote.jp,
                body_cn: data.quote.cn,
            });

            const single876Assets = [
                ['portrait', `/images/876/${slug}/portrait.webp`, 1],
                ['thumb', `/images/876/${slug}/thumb.webp`, 2],
                ['offer', `/images/876/${slug}/offer.webp`, 3],
                ['room', `/images/876/${slug}/room.webp`, 4],
                ['room_night', `/images/876/${slug}/room-night.webp`, 5],
                ['card', `/images/876/${slug}/card.webp`, 6],
                ['card_cn', `/images/876/${slug}/card-cn.webp`, 7],
            ];
            if (data.topScreen !== '/images/876/common/office-day.webp') {
                single876Assets.push(['visual', data.topScreen, 8]);
            }
            for (const [assetType, srcPath, sortOrder] of single876Assets) {
                const objectKey = resolveAssetObjectKey(srcPath, manifestByZipPath, imageStats);
                assets.push({
                    page_code: '876',
                    slug,
                    asset_type: assetType,
                    asset_key: '',
                    sort_order: sortOrder,
                    label_ja: null,
                    label_cn: null,
                    source_path: srcPath,
                    object_key: objectKey,
                });
            }
            for (let s = 1; s <= data.shots; s += 1) {
                const num = String(s).padStart(2, '0');
                const srcPath = `/images/876/${slug}/ds-${num}.webp`;
                const objectKey = resolveAssetObjectKey(srcPath, manifestByZipPath, imageStats);
                assets.push({
                    page_code: '876',
                    slug,
                    asset_type: 'ds_scene',
                    asset_key: num,
                    sort_order: s,
                    label_ja: null,
                    label_cn: null,
                    source_path: srcPath,
                    object_key: objectKey,
                });
            }
            if (data.later) {
                for (let lIdx = 0; lIdx < data.later.images.length; lIdx += 1) {
                    const srcPath = data.later.images[lIdx];
                    const objectKey = resolveAssetObjectKey(srcPath, manifestByZipPath, imageStats);
                    assets.push({
                        page_code: '876',
                        slug,
                        asset_type: 'sidem_later',
                        asset_key: String(lIdx + 1),
                        sort_order: lIdx + 1,
                        label_ja: null,
                        label_cn: null,
                        source_path: srcPath,
                        object_key: objectKey,
                    });
                }
            }
        } else if (pageCode === '961') {
            const data = idols961[slug];
            if (!data) throw new Error(`Missing IDOLS_961.${slug}`);

            pages.push({
                page_code: '961',
                slug,
                official_id: null,
                name_read: data.read,
                name_romaji: data.romaji,
                cv_cn: data.cv.cn,
                accent_color: null,
                profile_color: normalizeHexColor(data.color),
                name_outline: false,
                attribute: data.unit,
                attribute_cn: data.unit,
                extra_links: [],
                extra_data: {
                    unit: data.unit,
                    affiliation: data.affiliation,
                    appearances: data.appearances,
                },
                sort_order: data.order,
                is_visible: true,
                match_hints: {
                    name_ja: data.name.jp,
                    name_cn: data.name.cn,
                    raw_name_cn: data.name.cn,
                    cv_ja: data.cv.jp,
                },
            });

            if (data.moegirl) {
                profileUrlBackfills.push({
                    page_code: '961',
                    slug,
                    profile_url: data.moegirl,
                });
            }
            representativeColorRules.push({
                page_code: '961',
                slug,
                mode: 'lowercase_existing_only',
                color: null,
            });

            for (let fIdx = 0; fIdx < data.profile.length; fIdx += 1) {
                const [cnLabel, val] = data.profile[fIdx];
                const fieldKey = STATIC_CN_FIELD_MAP[cnLabel];
                if (!fieldKey) throw new Error(`Unmapped 961 field label: ${cnLabel}`);
                if (EXCLUDED_FACT_KEYS.has(fieldKey)) {
                    removedBirthdays.total += 1;
                    const bKey = `961:${fieldKey}`;
                    removedBirthdays.bySource[bKey] = (removedBirthdays.bySource[bKey] || 0) + 1;
                    continue;
                }
                facts.push({
                    page_code: '961',
                    slug,
                    field_key: fieldKey,
                    sort_order: fIdx + 1,
                    value_ja: val.jp,
                    value_cn: val.cn,
                });
            }

            texts.push({
                page_code: '961',
                slug,
                text_type: 'catchphrase',
                text_key: 'quote',
                sort_order: 0,
                title_ja: null,
                title_cn: null,
                body_ja: data.quote.jp,
                body_cn: data.quote.cn,
            });
            if (data.intro) {
                texts.push({
                    page_code: '961',
                    slug,
                    text_type: 'introduction',
                    text_key: 'intro',
                    sort_order: 0,
                    title_ja: null,
                    title_cn: null,
                    body_ja: data.intro.jp,
                    body_cn: data.intro.cn,
                });
            }

            const assets961 = [
                ['portrait', `/images/961/${slug}/portrait.webp`, 1, null, null],
                ['thumb', `/images/961/${slug}/thumb.webp`, 2, null, null],
                ['visual', data.visual.src, 3, data.visual.jp, data.visual.cn],
            ];
            for (const [assetType, srcPath, sortOrder, labelJa, labelCn] of assets961) {
                const objectKey = resolveAssetObjectKey(srcPath, manifestByZipPath, imageStats);
                assets.push({
                    page_code: '961',
                    slug,
                    asset_type: assetType,
                    asset_key: '',
                    sort_order: sortOrder,
                    label_ja: labelJa,
                    label_cn: labelCn,
                    source_path: srcPath,
                    object_key: objectKey,
                });
            }
        } else {
            throw new Error(`Unexpected static profile page: ${pageCode}`);
        }
    }

    // Self-check gates
    const pagesByCode = {};
    for (const p of pages) {
        pagesByCode[p.page_code] = (pagesByCode[p.page_code] || 0) + 1;
    }

    const residualField0To10 = facts.filter((f) => /^field_\d+$/.test(f.field_key)).length;
    const residualBirthdayFacts = facts.filter((f) => EXCLUDED_FACT_KEYS.has(f.field_key)).length;
    const hasLiteralN = (val) => typeof val === 'string' && val.includes('\\N');
    const residualLiteralBackslashN = [
        ...pages.map((p) => [p.name_read, p.name_romaji, p.cv_cn, p.attribute, p.attribute_cn]),
        ...facts.map((f) => [f.value_ja, f.value_cn]),
        ...texts.map((t) => [t.title_ja, t.title_cn, t.body_ja, t.body_cn]),
        ...assets.map((a) => [a.label_ja, a.label_cn]),
    ]
        .flat()
        .filter(hasLiteralN).length;

    const unreferencedAssets = assets.filter((a) => !manifestByObjectKey.has(a.object_key)).length;

    if (pages.length !== 356) throw new Error(`Expected 356 pages, got ${pages.length}`);
    const ungrouped = pages.filter((p) => ['cg', 'sc'].includes(p.page_code) && !p.attribute);
    if (ungrouped.length !== 0) throw new Error(`Pages without group: ${ungrouped.map((p) => `${p.page_code}/${p.slug}`)}`);
    if (residualField0To10 !== 0) throw new Error(`Residual field_0~10 found: ${residualField0To10}`);
    if (residualBirthdayFacts !== 0) throw new Error(`Residual birthday facts found: ${residualBirthdayFacts}`);
    if (residualLiteralBackslashN !== 0) throw new Error(`Residual \\N found: ${residualLiteralBackslashN}`);
    if (imageStats.missing.length !== 0 || unreferencedAssets !== 0) {
        throw new Error(`Missing assets: ${imageStats.missing.length}, unreferenced: ${unreferencedAssets}`);
    }

    const referencedObjectKeys = new Set(assets.map((a) => a.object_key));
    const unreferencedZipImages = manifestEntries.filter((e) => !referencedObjectKeys.has(e.objectKey));
    const unreferencedByGroup = {};
    for (const entry of unreferencedZipImages) {
        const parts = entry.zipPath.split('/');
        let group = parts.slice(0, 3).join('/');
        if (entry.zipPath.endsWith('.thumb.webp')) {
            group = `${parts.slice(0, 2).join('/')}/*.thumb.webp`;
        } else if (parts[1] === 'ml' && parts[2] === 'idols' && parts[4] === 'full.webp') {
            group = 'images/ml/idols/*/full.webp';
        }
        unreferencedByGroup[group] = (unreferencedByGroup[group] || 0) + 1;
    }

    const fieldKeyEnum = [...new Set(facts.map((f) => f.field_key))].sort();
    const textTypeEnum = [...new Set(texts.map((t) => t.text_type))].sort();
    const assetTypeEnum = [...new Set(assets.map((a) => a.asset_type))].sort();
    const pageCodeEnum = [...new Set(pages.map((p) => p.page_code))].sort();

    const imageManifestDoc = {
        generatedAt: new Date().toISOString(),
        zipPath: path.basename(options.imagesZip),
        totalFiles: manifestEntries.length,
        totalBytes: manifestEntries.reduce((sum, e) => sum + e.size, 0),
        entries: manifestEntries,
    };

    const cleanedDatasetDoc = {
        generatedAt: new Date().toISOString(),
        pages,
        facts,
        texts,
        assets,
        catalogBackfills: {
            profileUrls: profileUrlBackfills,
            representativeColorRules,
        },
    };

    const cleaningReportDoc = {
        generatedAt: new Date().toISOString(),
        summary: {
            totalPages: pages.length,
            totalFacts: facts.length,
            totalTexts: texts.length,
            totalAssets: assets.length,
            totalZipFiles: manifestEntries.length,
        },
        pagesByCode,
        gkFieldMapping: GK_FIELD_MAP,
        removedBirthdayFacts: removedBirthdays,
        literalBackslashNReplacements: {
            total: textStats.literalBackslashN,
            bySource: textStats.literalBackslashNBySource,
        },
        officialCnPatches: {
            total: textStats.officialCnPatches.length,
            details: textStats.officialCnPatches,
        },
        enums: {
            page_code: pageCodeEnum,
            field_key: fieldKeyEnum,
            text_type: textTypeEnum,
            asset_type: assetTypeEnum,
        },
        images: {
            zipTotal: manifestEntries.length,
            assetsReferencedInDataset: assets.length,
            uniqueAssetObjectKeys: referencedObjectKeys.size,
            exactMatches: imageStats.exactMatches,
            dotWebpMatches: imageStats.dotWebpMatches,
            stemWebpMatches: imageStats.stemWebpMatches,
            missingAssets: imageStats.missing.length,
            hitRate: '100.00%',
            extraStaticAndDynamicImages: {
                total: unreferencedZipImages.length,
                byGroup: unreferencedByGroup,
            },
        },
        assertions: {
            pagesIs356: pages.length === 356,
            residualField0To10,
            residualBirthdayFacts,
            residualLiteralBackslashN,
            missingAssetFiles: imageStats.missing.length,
        },
    };

    await fsp.mkdir(options.outDir, { recursive: true });
    await Promise.all([
        fsp.writeFile(
            path.join(options.outDir, 'image-manifest.json'),
            `${JSON.stringify(imageManifestDoc, null, 2)}\n`,
            'utf8'
        ),
        fsp.writeFile(
            path.join(options.outDir, 'cleaned-dataset.json'),
            `${JSON.stringify(cleanedDatasetDoc, null, 2)}\n`,
            'utf8'
        ),
        fsp.writeFile(
            path.join(options.outDir, 'cleaning-report.json'),
            `${JSON.stringify(cleaningReportDoc, null, 2)}\n`,
            'utf8'
        ),
    ]);

    process.stdout.write(`${JSON.stringify(cleaningReportDoc, null, 2)}\n`);
}

main().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
});
