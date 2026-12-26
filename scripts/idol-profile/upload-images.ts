import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { parseNodeDatabaseConfig } from '../../apps/api/src/config/database.ts';
import { parseNodeObjectStorageConfig } from '../../apps/api/src/config/object-storage.ts';
import { PostgresConnection } from '../../apps/api/src/infra/db/postgresql/connection.ts';
import { S3CompensationService } from '../../apps/api/src/infra/oss/s3/compensation-service.ts';
import { S3ObjectStorage } from '../../apps/api/src/infra/oss/s3/object-storage.ts';
import { S3UploadStateMachine } from '../../apps/api/src/infra/oss/s3/upload-state-machine.ts';

const REPO_ROOT = path.resolve(__dirname, '../..');
const WORKSPACE_ROOT = path.resolve(REPO_ROOT, '..');
const DEFAULT_MANIFEST = path.join(REPO_ROOT, 'data/idol-profile/image-manifest.json');
const DEFAULT_ZIP = path.join(WORKSPACE_ROOT, 'idol-profile-images-20261214.zip');
const DEFAULT_REPORT = path.join(REPO_ROOT, 'data/idol-profile/upload-report.json');

const require = createRequire(path.join(REPO_ROOT, 'apps/api/package.json'));
const yauzl = require('yauzl') as typeof import('yauzl');

interface ManifestEntry {
    zipPath: string;
    objectKey: string;
    contentType: string;
    size: number;
    sha256: string;
}

interface ImageManifest {
    totalFiles: number;
    totalBytes: number;
    entries: ManifestEntry[];
}

interface CliOptions {
    apply: boolean;
    concurrency: number;
    manifestPath: string;
    imagesZipPath: string;
    reportPath: string;
    verifyAll: boolean;
}

function parseArgs(argv: string[]): CliOptions {
    const opts: CliOptions = {
        apply: false,
        concurrency: 8,
        manifestPath: DEFAULT_MANIFEST,
        imagesZipPath: DEFAULT_ZIP,
        reportPath: DEFAULT_REPORT,
        verifyAll: true,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--') continue;
        if (arg === '--apply') opts.apply = true;
        else if (arg === '--dry-run') opts.apply = false;
        else if (arg === '--no-verify-all') opts.verifyAll = false;
        else if (arg === '--concurrency') {
            const val = Number(argv[++i]);
            if (!Number.isInteger(val) || val < 1 || val > 32) {
                throw new Error('--concurrency must be an integer between 1 and 32');
            }
            opts.concurrency = val;
        } else if (arg === '--manifest' && argv[i + 1]) {
            opts.manifestPath = path.resolve(argv[++i]);
        } else if (arg === '--images-zip' && argv[i + 1]) {
            opts.imagesZipPath = path.resolve(argv[++i]);
        } else if (arg === '--report' && argv[i + 1]) {
            opts.reportPath = path.resolve(argv[++i]);
        } else if (arg === '--help' || arg === '-h') {
            process.stdout.write(
                'Usage: tsx scripts/idol-profile/upload-images.ts [--dry-run | --apply] [--concurrency 8]\n'
            );
            process.exit(0);
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return opts;
}

async function resolveTargetEnvironment(): Promise<NodeJS.ProcessEnv> {
    if (process.env.DATABASE_URL?.trim() && process.env.IMS_S3_BUCKET?.trim()) {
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

function applyEnvironment(env: NodeJS.ProcessEnv): void {
    for (const [key, value] of Object.entries(env)) {
        if (value !== undefined && process.env[key] === undefined) {
            process.env[key] = value;
        }
    }
}

async function mapConcurrent<T, R>(
    items: readonly T[],
    concurrency: number,
    worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
    const results = new Array<R>(items.length);
    let cursor = 0;
    async function consume(): Promise<void> {
        while (cursor < items.length) {
            const index = cursor;
            cursor += 1;
            results[index] = await worker(items[index], index);
        }
    }
    await Promise.all(
        Array.from({ length: Math.min(concurrency, items.length) }, () => consume())
    );
    return results;
}

async function uploadFromZipStream(
    zipPath: string,
    targetsByZipPath: Map<string, ManifestEntry>,
    concurrency: number,
    storage: S3ObjectStorage
): Promise<Map<string, 'uploaded' | 'replaced'>> {
    const outcomes = new Map<string, 'uploaded' | 'replaced'>();
    if (targetsByZipPath.size === 0) return outcomes;

    await new Promise<void>((resolve, reject) => {
        yauzl.open(zipPath, { lazyEntries: true }, (openErr, zipfile) => {
            if (openErr || !zipfile) {
                reject(openErr || new Error('Failed to open zip file'));
                return;
            }
            let activeUploads = 0;
            let eof = false;
            let failed = false;
            let readingEntry = false;

            const maybeFinish = () => {
                if (!failed && eof && activeUploads === 0) {
                    resolve();
                }
            };

            const fail = (err: unknown) => {
                if (failed) return;
                failed = true;
                try {
                    zipfile.close();
                } catch {
                    // ignore
                }
                reject(err);
            };

            const pumpNext = () => {
                if (failed || eof || readingEntry) return;
                if (activeUploads < concurrency) {
                    readingEntry = true;
                    zipfile.readEntry();
                }
            };

            zipfile.on('entry', (entry) => {
                readingEntry = false;
                if (failed) return;
                const manifestEntry = targetsByZipPath.get(entry.fileName);
                if (!manifestEntry) {
                    pumpNext();
                    return;
                }
                zipfile.openReadStream(entry, (streamErr, stream) => {
                    if (streamErr || !stream) {
                        fail(streamErr || new Error(`Failed to open stream for ${entry.fileName}`));
                        return;
                    }
                    const chunks: Buffer[] = [];
                    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
                    stream.on('error', fail);
                    stream.on('end', () => {
                        if (failed) return;
                        const body = Buffer.concat(chunks);
                        const digest = crypto.createHash('sha256').update(body).digest('hex');
                        if (body.byteLength !== manifestEntry.size || digest !== manifestEntry.sha256) {
                            fail(new Error(`Zip integrity mismatch for ${manifestEntry.zipPath}`));
                            return;
                        }
                        activeUploads += 1;
                        void (async () => {
                            try {
                                const hadExisting = await storage.currentObjectId(manifestEntry.objectKey);
                                await storage.put(manifestEntry.objectKey, body, {
                                    contentType: manifestEntry.contentType,
                                    sha256: manifestEntry.sha256,
                                    metadata: {
                                        source: 'idol-profile-images-20261214.zip',
                                        zipPath: manifestEntry.zipPath,
                                    },
                                });
                                outcomes.set(
                                    manifestEntry.objectKey,
                                    hadExisting ? 'replaced' : 'uploaded'
                                );
                            } finally {
                                activeUploads -= 1;
                                maybeFinish();
                                pumpNext();
                            }
                        })().catch(fail);

                        // Immediately request next zip entry if concurrency slot remains.
                        pumpNext();
                    });
                });
            });

            zipfile.on('end', () => {
                readingEntry = false;
                eof = true;
                maybeFinish();
            });
            zipfile.on('error', fail);
            pumpNext();
        });
    });

    return outcomes;
}

async function main(): Promise<void> {
    const options = parseArgs(process.argv.slice(2));
    const targetEnv = await resolveTargetEnvironment();
    applyEnvironment(targetEnv);

    const databaseConfig = parseNodeDatabaseConfig(targetEnv);
    const storageConfig = parseNodeObjectStorageConfig(targetEnv);
    if (storageConfig.type !== 's3') {
        throw new Error('upload-images requires IMS_OBJECT_STORAGE=s3');
    }

    const manifestRaw = await fsp.readFile(options.manifestPath, 'utf8');
    const manifest = JSON.parse(manifestRaw) as ImageManifest;
    if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) {
        throw new Error(`Invalid or empty image manifest: ${options.manifestPath}`);
    }

    const database = PostgresConnection.create(databaseConfig);
    const client = new S3Client({
        region: storageConfig.region,
        endpoint: storageConfig.endpoint,
        forcePathStyle: storageConfig.forcePathStyle,
        credentials:
            targetEnv.AWS_ACCESS_KEY_ID && targetEnv.AWS_SECRET_ACCESS_KEY
                ? {
                      accessKeyId: targetEnv.AWS_ACCESS_KEY_ID,
                      secretAccessKey: targetEnv.AWS_SECRET_ACCESS_KEY,
                  }
                : undefined,
    });
    const state = new S3UploadStateMachine(database);
    await state.initialize();

    let storage: S3ObjectStorage;
    const compensation = new S3CompensationService(
        database,
        state,
        (objectId, physicalKey, storageScope) =>
            storage.deletePhysicalObject(objectId, physicalKey, storageScope)
    );
    storage = new S3ObjectStorage(
        client,
        {
            bucket: storageConfig.bucket,
            publicReadUrlBase: storageConfig.publicReadUrlBase,
            prefix: storageConfig.prefix,
            readUrlTtlSeconds: storageConfig.readUrlTtlSeconds,
        },
        (command, expiresIn) => getSignedUrl(client, command, { expiresIn }),
        state,
        compensation
    );

    try {
        // Pre-check existing ready public objects in a single DB query + HeadObject check.
        const checkResults = await mapConcurrent(
            manifest.entries,
            Math.max(options.concurrency, 16),
            async (entry) => {
                const snap = await state.snapshot(entry.objectKey);
                const matchesMeta =
                    snap !== null &&
                    snap.state === 'ready' &&
                    snap.storageScope === 'public' &&
                    snap.size === entry.size &&
                    snap.sha256 === entry.sha256;
                if (matchesMeta && (await storage.exists(entry.objectKey))) {
                    return { entry, status: 'skipped' as const, hadExisting: true };
                }
                return {
                    entry,
                    status: snap ? ('would-replace' as const) : ('would-upload' as const),
                    hadExisting: snap !== null,
                };
            }
        );

        const targetsByZipPath = new Map<string, ManifestEntry>();
        let skippedCount = 0;
        let wouldUploadCount = 0;
        let wouldReplaceCount = 0;

        for (const item of checkResults) {
            if (item.status === 'skipped') {
                skippedCount += 1;
            } else {
                if (item.status === 'would-replace') wouldReplaceCount += 1;
                else wouldUploadCount += 1;
                targetsByZipPath.set(item.entry.zipPath, item.entry);
            }
        }

        let uploadedCount = 0;
        let replacedCount = 0;
        if (options.apply && targetsByZipPath.size > 0) {
            const outcomes = await uploadFromZipStream(
                options.imagesZipPath,
                targetsByZipPath,
                options.concurrency,
                storage
            );
            for (const outcome of outcomes.values()) {
                if (outcome === 'replaced') replacedCount += 1;
                else uploadedCount += 1;
            }
        }

        // Full existence & publicReadUrl check plus representative read-back SHA-256 verification.
        let verifiedExistsCount = 0;
        let missingAfterRunCount = 0;
        let publicUrlCount = 0;
        const sampleVerifications: Array<{
            objectKey: string;
            contentType: string;
            size: number;
            sha256Matched: boolean;
            publicUrl: string | null;
            httpStatus: number | null;
        }> = [];

        if (options.apply || skippedCount === manifest.entries.length) {
            if (options.verifyAll) {
                const existChecks = await mapConcurrent(
                    manifest.entries,
                    Math.max(options.concurrency, 16),
                    async (entry) => {
                        const [exists, publicUrl] = await Promise.all([
                            storage.exists(entry.objectKey),
                            storage.createPublicReadUrl(entry.objectKey),
                        ]);
                        return { exists, hasPublicUrl: Boolean(publicUrl) };
                    }
                );
                for (const res of existChecks) {
                    if (res.exists) verifiedExistsCount += 1;
                    else missingAfterRunCount += 1;
                    if (res.hasPublicUrl) publicUrlCount += 1;
                }
            }

            // Pick 1 representative image per top-level folder under idol-profiles/
            const sampledByPrefix = new Map<string, ManifestEntry>();
            for (const entry of manifest.entries) {
                const category = entry.objectKey.split('/')[1] || 'root';
                if (!sampledByPrefix.has(category)) {
                    sampledByPrefix.set(category, entry);
                }
            }
            for (const entry of sampledByPrefix.values()) {
                const stored = await storage.get(entry.objectKey);
                const actualSha = stored
                    ? crypto.createHash('sha256').update(stored.body).digest('hex')
                    : null;
                const publicUrl = await storage.createPublicReadUrl(entry.objectKey);
                let httpStatus: number | null = null;
                if (publicUrl) {
                    const response = await fetch(publicUrl, { method: 'HEAD' });
                    httpStatus = response.status;
                }
                sampleVerifications.push({
                    objectKey: entry.objectKey,
                    contentType: stored?.contentType || '',
                    size: stored?.size || 0,
                    sha256Matched: actualSha === entry.sha256 && stored?.size === entry.size,
                    publicUrl,
                    httpStatus,
                });
            }
        }

        const report = {
            generatedAt: new Date().toISOString(),
            mode: options.apply ? 'apply' : 'dry-run',
            bucket: storageConfig.bucket,
            endpoint: storageConfig.endpoint || null,
            concurrency: options.concurrency,
            totalManifestEntries: manifest.entries.length,
            counts: {
                skipped: skippedCount,
                wouldUpload: options.apply ? 0 : wouldUploadCount,
                wouldReplace: options.apply ? 0 : wouldReplaceCount,
                uploaded: uploadedCount,
                replaced: replacedCount,
            },
            verification: {
                verifiedExistsCount,
                missingAfterRunCount,
                publicUrlCount,
                sampleVerifications,
            },
        };

        await fsp.mkdir(path.dirname(options.reportPath), { recursive: true });
        await fsp.writeFile(
            options.reportPath,
            `${JSON.stringify(report, null, 2)}\n`,
            'utf8'
        );

        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        if (options.apply && missingAfterRunCount > 0) {
            throw new Error(`Missing objects after upload: ${missingAfterRunCount}`);
        }
        if (sampleVerifications.some((s) => !s.sha256Matched)) {
            throw new Error('Sample SHA-256 read-back verification failed');
        }
    } finally {
        storage.close();
        await database.close();
    }
}

main().catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : String(error));
    process.exitCode = 1;
});
