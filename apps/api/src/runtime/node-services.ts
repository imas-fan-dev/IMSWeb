import "@/runtime/node-environment";
import { S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { NodeDatabaseConfig } from "@/config/database";
import type { NodeObjectStorageConfig } from "@/config/object-storage";
import type { CacheStore, RateLimiter } from "@/ports/cache";
import type {
    PlatformEmailDeliveryQueue,
    PlatformEmailJobPayloadCipher,
    PlatformEmailResendPolicyCache,
} from "@/ports/email-delivery";
import type {
    AdminAccountRepository,
    AuditRepository,
    BackofficeAuthRepository,
    EventRepository,
    EditorialRepository,
    FudabaRepository,
    HomepageLinkRepository,
    NamecardRepository,
    NamecardCharacterRepository,
    NamecardTagRepository,
    NamecardUnitRepository,
    NewsRepository,
    PlatformAccountRepository,
    ReactionRepository,
    SitePackageRepository,
    StoryRepository,
} from "@/ports/repositories";
import type { ManagedSqlDatabase } from "@/infra/db/sql/database";
import type {
    CompensationService,
    ObjectStorage,
    ObjectStorageServices,
} from "@/ports/object-storage";
import type {
    NodeRuntimeServices,
    RuntimeServices,
} from "@/ports/runtime-services";
import {
    COMPENSATION_DIR,
    EVENT_BASE,
    PUBLIC_DIR,
    STORY_DATA_DIR,
    UPLOADS_DIR,
    ensureRuntimeDirectories,
} from "@/config/paths";
import {
    BACKOFFICE_JWT_SECRET,
    CLIENT_ADDRESS_SOURCE,
    COOKIE_OPTIONS,
    FUDABA_GEOCODING_CONFIG,
    FUDABA_MAP_ENABLED,
    FUDABA_MAP_STYLE_URLS,
    FUDABA_PUBLIC_READ_ENABLED,
    FUDABA_WRITE_ENABLED,
    FUDABA_MESSAGE_CREATE_ENABLED,
    IS_PRODUCTION,
    LEGACY_BACKOFFICE_JWT_SECRET,
    PLATFORM_JWT_SECRET,
    SITE_PACKAGE_MAX_UPLOAD_BYTES,
    STORY_MAX_UPLOAD_BYTES,
    SUPER_ADMIN_USERNAME,
} from "@/config/env";
import { parseNodeObjectStorageConfig } from "@/config/object-storage";
import { parseNodeDatabaseConfig } from "@/config/database";
import { parseNodeCacheConfig } from "@/config/cache";
import { MemoryCache } from "@/infra/cache/memory/cache";
import { MemoryRateLimiter } from "@/infra/cache/memory/rate-limiter";
import { PostgresqlIdempotencyStore } from "@/infra/cache/postgresql/idempotency-store";
import { CachedPlatformEmailResendPolicyReader } from "@/infra/cache/valkey/platform-email-resend-policy-reader";
import { createValkeyClient, ValkeyCache } from "@/infra/cache/valkey/cache";
import { ValkeyPlatformEmailResendPolicyCache } from "@/infra/cache/valkey/platform-email-resend-policy";
import { ValkeyRateLimiter } from "@/infra/cache/valkey/rate-limiter";
import { PostgresConnection } from "@/infra/db/postgresql/connection";
import { PostgresqlSchemaStrategy } from "@/infra/db/postgresql/schema-strategy";
import { SqlAdminAccountRepository } from "@/infra/db/repositories/admin-account-repository";
import { SqlAuditRepository } from "@/infra/db/repositories/audit-repository";
import { SqlBackofficeAuthRepository } from "@/infra/db/repositories/backoffice-auth-repository";
import { SqlCoreRepository } from "@/infra/db/repositories/core-repository";
import { SqlEditorialRepository } from "@/infra/db/repositories/editorial-repository";
import { SqlEventRepository } from "@/infra/db/repositories/event-repository";
import { SqlFudabaRepository } from "@/infra/db/repositories/fudaba-repository";
import { SqlHomepageLinkRepository } from "@/infra/db/repositories/homepage-link-repository";
import { SqlNamecardCharacterRepository } from "@/infra/db/repositories/namecard-character-repository";
import { SqlNamecardUnitRepository } from "@/infra/db/repositories/namecard-unit-repository";
import { SqlNamecardTagRepository } from "@/infra/db/repositories/namecard-tag-repository";
import { SqlCatalogRepository } from "@/infra/db/repositories/catalog-repository";
import { SqlCatalogCharacterProfileRepository } from "@/infra/db/repositories/catalog-character-profile-repository";
import type { CatalogRepository } from "@/ports/repositories/catalog";
import type { IdolProfileRepository } from "@/ports/repositories/idol-profiles";
import { FilesystemIdolProfileTemplates } from "@/infra/http/filesystem/idol-profile-templates";
import { parseIdolProfileConfig, resolveIdolProfileWebRoot } from "@/config/idol-profile";
import { SqlNewsRepository } from "@/infra/db/repositories/news-repository";
import { SqlPlatformAccountRepository } from "@/infra/db/repositories/platform-account-repository";
import { SqlStationMessageRepository } from "@/infra/db/repositories/station-message-repository";
import { SqlPlatformEmailConfigurationRepository } from "@/infra/db/repositories/platform-email-configuration-repository";
import { SqlPlatformEmailDeliveryRepository } from "@/infra/db/repositories/platform-email-delivery-repository";
import { SqlReactionRepository } from "@/infra/db/repositories/reaction-repository";
import { SqlSitePackageRepository } from "@/infra/db/repositories/site-package-repository";
import { SqlStoryRepository } from "@/infra/db/repositories/story-repository";
import { StreamingUploadParser } from "@/infra/http/busboy/upload-parser";
import { FilesystemCompensationService } from "@/infra/oss/filesystem/compensation-service";
import {
    FilesystemObjectStorage,
    type FilesystemStorageRoots,
} from "@/infra/oss/filesystem/object-storage";
import {
    FrontendStaticAssets,
    listFrontendFiles,
    NodeStaticAssets,
} from "@/infra/http/filesystem/static-assets";
import { PostgresqlObjectDeletionWorker } from "@/infra/db/postgresql/object-deletion-worker";
import { S3CompensationService } from "@/infra/oss/s3/compensation-service";
import { S3ObjectStorage } from "@/infra/oss/s3/object-storage";
import { S3UploadStateMachine } from "@/infra/oss/s3/upload-state-machine";
import { SharpImageProcessor } from "@/infra/media/sharp/image-processor";
import { BcryptPasswordVerifier } from "@/infra/security/bcrypt/password-verifier";
import { parsePlatformOAuthConfig } from "@/config/platform-oauth";
import { PlatformEmailJobPayloadCipherAdapter } from "@/infra/email/smtp/platform-email-job-payload";
import { ConfiguredPlatformEmailService } from "@/infra/email/smtp/platform-email-service";
import { PlatformEmailSecretCipher } from "@/infra/email/smtp/platform-email-secrets";
import { ConfiguredPlatformOAuthClient } from "@/infra/oauth/platform-oauth-client";
import { PlatformOAuthSecretCipher } from "@/infra/oauth/platform-oauth-secrets";
import { HmacBackofficeTokenService } from "@/infra/security/hmac/token-service";
import { HmacPlatformTokenService } from "@/infra/security/hmac/platform-token-service";
import { NodeObjectCleanupRunner } from "@/runtime/node-object-cleanup-runner";
import { openValkeyMailQueue, requireMailQueueUrl, type ValkeyMailQueue } from '@/infra/cache/valkey/mail-queue';
import { PostgresNamecardNotificationListener } from "@/infra/db/postgresql/namecard-notification-listener";
import { NodeStationMessageRunner } from "@/runtime/node-station-message-runner";

interface InitializableResource {
    initialize(): Promise<void>;
    close(): Promise<void>;
}

interface CoreRepositoryAdapter
    extends InitializableResource, NamecardRepository {}

interface StoryRepositoryAdapter
    extends InitializableResource, StoryRepository {}

interface PlatformAccountRepositoryAdapter
    extends InitializableResource, PlatformAccountRepository {}

interface FudabaRepositoryAdapter
    extends InitializableResource, FudabaRepository {}

interface NodeRepositories {
    database: ManagedSqlDatabase;
    core: CoreRepositoryAdapter;
    backofficeAuth: BackofficeAuthRepository;
    adminAccounts: AdminAccountRepository;
    audit: AuditRepository;
    news: NewsRepository;
    events: EventRepository;
    editorial: EditorialRepository;
    reactions: ReactionRepository;
    homepageLinks: HomepageLinkRepository;
    sitePackages: SitePackageRepository;
    namecardCharacters: NamecardCharacterRepository;
    namecardUnits: NamecardUnitRepository;
    namecardTags: NamecardTagRepository;
    catalog: CatalogRepository;
    idolProfiles: IdolProfileRepository;
    platform: PlatformAccountRepositoryAdapter;
    fudaba: FudabaRepositoryAdapter;
    story: StoryRepositoryAdapter;
}

export function validateFudabaPublicReadStorage(
    enabled: boolean,
    config: NodeObjectStorageConfig,
): void {
    if (!enabled) return;
    if (config.type !== "s3") {
        throw new Error(
            "IMS_OBJECT_STORAGE=s3 is required when " +
                "IMS_FUDABA_PUBLIC_READ_ENABLED=true",
        );
    }
    if (!config.publicReadUrlBase) {
        throw new Error(
            "IMS_PUBLIC_READ_URL_BASE is required when " +
                "IMS_FUDABA_PUBLIC_READ_ENABLED=true",
        );
    }
}

interface NodeCacheServices {
    cache: CacheStore;
    rateLimiter: RateLimiter;
    platformEmailResendPolicyCache?: PlatformEmailResendPolicyCache;
}

async function createNodeCacheServices(
    config: ReturnType<typeof parseNodeCacheConfig>,
): Promise<NodeCacheServices> {
    if (config.backend === "valkey") {
        const client = await createValkeyClient(config);
        return {
            cache: new ValkeyCache(client, { keyPrefix: config.keyPrefix }),
            rateLimiter: new ValkeyRateLimiter(client, {
                keyPrefix: config.keyPrefix,
            }),
            platformEmailResendPolicyCache:
                new ValkeyPlatformEmailResendPolicyCache(client, {
                    keyPrefix: config.keyPrefix,
                }),
        };
    }
    return { cache: new MemoryCache(), rateLimiter: new MemoryRateLimiter() };
}

function createNodeRepositories(config: NodeDatabaseConfig): NodeRepositories {
    const database = PostgresConnection.create(config);
    const schema = new PostgresqlSchemaStrategy();
    return {
        database,
        core: new SqlCoreRepository(database, schema),
        backofficeAuth: new SqlBackofficeAuthRepository(database),
        adminAccounts: new SqlAdminAccountRepository(database),
        audit: new SqlAuditRepository(database),
        news: new SqlNewsRepository(database),
        events: new SqlEventRepository(database),
        editorial: new SqlEditorialRepository(database),
        reactions: new SqlReactionRepository(database),
        homepageLinks: new SqlHomepageLinkRepository(database),
        sitePackages: new SqlSitePackageRepository(database),
        namecardCharacters: new SqlNamecardCharacterRepository(database),
        namecardUnits: new SqlNamecardUnitRepository(database),
        namecardTags: new SqlNamecardTagRepository(database),
        catalog: new SqlCatalogRepository(database),
        idolProfiles: new SqlCatalogCharacterProfileRepository(database),
        platform: new SqlPlatformAccountRepository(database, schema),
        fudaba: new SqlFudabaRepository(database, schema),
        story: new SqlStoryRepository(database, schema),
    };
}

async function createNodeObjectStorage(
    config: NodeObjectStorageConfig,
    filesystemRoots: FilesystemStorageRoots,
    database: ManagedSqlDatabase,
    catalog: CatalogRepository,
): Promise<ObjectStorageServices> {
    if (config.type === "filesystem") {
        const storage = new FilesystemObjectStorage(filesystemRoots, {
            publicReadUrlBase: config.publicReadUrlBase,
        });
        return createNodeObjectStorageServices(
            database,
            storage,
            new FilesystemCompensationService(COMPENSATION_DIR, (key) => catalog.hasMediaReference(key)),
        );
    }
    const client = new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: config.forcePathStyle,
    });
    const signingClient = config.publicEndpoint
        ? new S3Client({
              region: config.region,
              endpoint: config.publicEndpoint,
              forcePathStyle: config.forcePathStyle,
          })
        : client;
    const options = {
        bucket: config.bucket,
        publicReadUrlBase: config.publicReadUrlBase,
        prefix: config.prefix,
        readUrlTtlSeconds: config.readUrlTtlSeconds,
    };
    const state = new S3UploadStateMachine(database);
    try {
        await state.initialize();
    } catch (error) {
        client.destroy();
        if (signingClient !== client) signingClient.destroy();
        throw error;
    }
    let storage: S3ObjectStorage;
    const compensation = new S3CompensationService(
        database,
        state,
        (objectId, physicalKey, storageScope) =>
            storage.deletePhysicalObject(objectId, physicalKey, storageScope),
        (key) => catalog.hasMediaReference(key),
    );
    storage = new S3ObjectStorage(
        client,
        options,
        (command, expiresIn) =>
            getSignedUrl(signingClient, command, { expiresIn }),
        state,
        compensation,
        signingClient === client ? undefined : signingClient,
    );
    return createNodeObjectStorageServices(database, storage, compensation);
}

function createNodeObjectStorageServices(
    database: ManagedSqlDatabase,
    storage: ObjectStorage,
    compensation: CompensationService,
): ObjectStorageServices {
    const objectDeletions = new PostgresqlObjectDeletionWorker(
        database,
        storage,
    );
    const objectCleanup = new NodeObjectCleanupRunner(
        objectDeletions,
        compensation,
        storage,
    );
    objectCleanup.start();
    return { compensation, objectCleanup, objectDeletions, storage };
}

export async function initializeNodeRepositories(
    ...repositories: InitializableResource[]
): Promise<void> {
    try {
        for (const repository of repositories) await repository.initialize();
    } catch (error) {
        const reverseOrdered = Array.from(
            { length: repositories.length },
            (_, index) => repositories[repositories.length - index - 1],
        );
        await Promise.allSettled(
            reverseOrdered.map((repository) => repository.close()),
        );
        throw error;
    }
}

async function closeRuntimeServices(services: RuntimeServices): Promise<void> {
    const backofficeAuth = services.backofficeAuth as
        | (BackofficeAuthRepository & Partial<InitializableResource>)
        | undefined;
    // SqlCoreRepository remains the database lifecycle owner until the
    // Namecard capability is extracted.
    const core = services.namecards as
        | (NamecardRepository & Partial<InitializableResource>)
        | undefined;
    const story = services.story as
        | (StoryRepository & Partial<InitializableResource>)
        | undefined;
    const platform = services.platformAccounts as
        | (PlatformAccountRepository & Partial<InitializableResource>)
        | undefined;
    const fudaba = services.fudaba as
        | (FudabaRepository & Partial<InitializableResource>)
        | undefined;
    const cleanupResults = await Promise.allSettled(
        [
            services.objectCleanup ? services.objectCleanup.close() : undefined,
            services.namecardNotificationEvents?.close?.(),
            services.stationMessageRunner
                ? services.stationMessageRunner.close()
                : undefined,
        ].filter(
            (operation): operation is Promise<void> => Boolean(operation),
        ),
    );
    const resourceResults = await Promise.allSettled(
        [
            Promise.resolve().then(() => (services as Partial<NodeRuntimeServices>).closeMailQueue?.()),
            services.cache?.close
                ? Promise.resolve().then(() => services.cache?.close?.())
                : undefined,
            services.storage?.close
                ? Promise.resolve().then(() => services.storage?.close?.())
                : undefined,
            story?.close?.(),
            fudaba?.close?.(),
            platform?.close?.(),
            backofficeAuth?.close?.(),
            core?.close?.(),
        ].filter((operation): operation is Promise<void> => Boolean(operation)),
    );
    const failures = [...cleanupResults, ...resourceResults].filter(
        (result): result is PromiseRejectedResult =>
            result.status === "rejected",
    );
    if (failures.length)
        throw new AggregateError(
            failures.map((result) => result.reason),
            "Failed to close Node services",
        );
}

export function createNodeServiceLifecycle<Services extends RuntimeServices>(
    factory: () => Promise<Services>,
): {
    resolve(): Promise<Services>;
    close(): Promise<void>;
} {
    let current: Promise<Services> | undefined;
    let closing: Promise<void> | undefined;
    return {
        resolve(): Promise<Services> {
            if (!current) {
                const created = factory();
                current = created;
                void created.catch(() => {
                    if (current === created) current = undefined;
                });
            }
            return current;
        },
        close(): Promise<void> {
            if (!current) return Promise.resolve();
            if (closing) return closing;
            const target = current;
            closing = (async () => {
                const services = await target.catch(() => undefined);
                if (services) await closeRuntimeServices(services);
            })().finally(() => {
                if (current === target) current = undefined;
                closing = undefined;
            });
            return closing;
        },
    };
}

export async function createNodeServices(): Promise<NodeRuntimeServices> {
    const objectStorage = parseNodeObjectStorageConfig();
    validateFudabaPublicReadStorage(FUDABA_PUBLIC_READ_ENABLED, objectStorage);
    const database = parseNodeDatabaseConfig(process.env);
    const cacheConfig = parseNodeCacheConfig();
    const platformOAuthConfig = parsePlatformOAuthConfig();
    ensureRuntimeDirectories(objectStorage.type === "filesystem");
    const {
        database: connection,
        core,
        backofficeAuth,
        adminAccounts,
        audit,
        news,
        events,
        editorial,
        reactions,
        homepageLinks,
        sitePackages,
        namecardCharacters,
        namecardUnits,
        namecardTags,
        catalog,
        idolProfiles,
        platform,
        fudaba,
        story,
    } = createNodeRepositories(database);
    const namecardNotificationEvents = new PostgresNamecardNotificationListener(database);
    let mailQueue: ValkeyMailQueue | undefined;
    let cacheServices: NodeCacheServices | undefined;
    let objectStorageInfrastructure: ObjectStorageServices | undefined;
    try {
        await initializeNodeRepositories(core, platform, fudaba, story);
        if (IS_PRODUCTION || SUPER_ADMIN_USERNAME) {
            await adminAccounts.ensureSuperAdmin(SUPER_ADMIN_USERNAME);
        }
        const platformOAuth = new ConfiguredPlatformOAuthClient(
            platformOAuthConfig,
            platform,
            new PlatformOAuthSecretCipher(PLATFORM_JWT_SECRET),
            globalThis.fetch,
        );
        const platformEmailConfigurationStore =
            new SqlPlatformEmailConfigurationRepository(connection);
        cacheServices = await createNodeCacheServices(cacheConfig);
        const platformEmail = new ConfiguredPlatformEmailService(
            platformEmailConfigurationStore,
            new PlatformEmailSecretCipher(PLATFORM_JWT_SECRET),
            undefined,
            undefined,
            {
                resendPolicyCache: cacheServices.platformEmailResendPolicyCache,
            },
        );
        const platformEmailResendPolicy =
            new CachedPlatformEmailResendPolicyReader(
                platformEmailConfigurationStore,
                cacheServices.platformEmailResendPolicyCache,
            );
        const queue = mailQueue = await openValkeyMailQueue(requireMailQueueUrl(process.env));
        const platformEmailDeliveryQueue: PlatformEmailDeliveryQueue =
            new SqlPlatformEmailDeliveryRepository(connection, async (input, deadlineAt) => {
                const { jobId, purpose, deliveryToken, payloadVersion, payloadCiphertext } = input;
                await queue.enqueue({ kind: 'verification', jobId, purpose, deliveryToken, payloadVersion, payloadCiphertext, deadlineAt });
            });
        const platformEmailJobPayloadCipher: PlatformEmailJobPayloadCipher =
            new PlatformEmailJobPayloadCipherAdapter(PLATFORM_JWT_SECRET);
        const cache = cacheServices.cache;
        const filesystemRoots = {
            publicDir: PUBLIC_DIR,
            uploadsDir: UPLOADS_DIR,
            chronicleDir: EVENT_BASE,
            storyDataDir: STORY_DATA_DIR,
        };
        objectStorageInfrastructure = await createNodeObjectStorage(
            objectStorage,
            filesystemRoots,
            connection,
            catalog,
        );
        const stationMessages = new SqlStationMessageRepository(connection);
        const stationMessageRunner = new NodeStationMessageRunner(stationMessages);
        stationMessageRunner.start();
        namecardNotificationEvents.start();
        return {
            namecardNotificationEvents,
            backofficeAuth,
            adminAccounts,
            platformAccounts: platform,
            fudaba,
            audit,
            news,
            events,
            editorial,
            namecards: core,
            reactions,
            homepageLinks,
            sitePackages,
            namecardCharacters,
            namecardUnits,
            namecardTags,
            catalog,
            idolProfiles,
            stationMessages,
            story,
            ...objectStorageInfrastructure,
            cache,
            images: new SharpImageProcessor(),
            staticAssets: new FrontendStaticAssets(
                new NodeStaticAssets(PUBLIC_DIR),
                new Set(listFrontendFiles(PUBLIC_DIR)),
            ),
            idolProfileTemplates: new FilesystemIdolProfileTemplates(
                resolveIdolProfileWebRoot(),
            ),
            uploads: new StreamingUploadParser(),
            idempotency: new PostgresqlIdempotencyStore(connection),
            rateLimiter: cacheServices.rateLimiter,
            health: {
                async check() {
                    await connection
                        .prepare("SELECT 1 AS ready")
                        .first("ready");
                    await Promise.all([cache.ping(), queue.ping()]);
                },
            },
            passwords: new BcryptPasswordVerifier(),
            platformEmailConfiguration: platformEmail,
            platformEmailMessageSender: platformEmail,
            stationMessageRunner,
            closeMailQueue: () => queue.close(),
            platformEmailDeliveryQueue,
            platformEmailJobPayloadCipher,
            platformEmailResendPolicyCache:
                cacheServices.platformEmailResendPolicyCache,
            platformEmailResendPolicy,
            platformOAuth,
            backofficeTokens: new HmacBackofficeTokenService(
                BACKOFFICE_JWT_SECRET,
                LEGACY_BACKOFFICE_JWT_SECRET,
            ),
            platformTokens: new HmacPlatformTokenService(PLATFORM_JWT_SECRET),
            fetch: globalThis.fetch,
            config: {
                cookieSecure: COOKIE_OPTIONS.secure,
                storyMaxUploadBytes: STORY_MAX_UPLOAD_BYTES,
                sitePackageMaxUploadBytes: SITE_PACKAGE_MAX_UPLOAD_BYTES,
                clientAddressSource: CLIENT_ADDRESS_SOURCE,
                fudabaPublicReadEnabled: FUDABA_PUBLIC_READ_ENABLED,
                fudabaWriteEnabled: FUDABA_WRITE_ENABLED,
                fudabaMessageCreateEnabled: FUDABA_MESSAGE_CREATE_ENABLED,
                fudabaMapEnabled: FUDABA_MAP_ENABLED,
                fudabaMapSources: FUDABA_MAP_STYLE_URLS.map((styleUrl) => ({ provider: 'maplibre', styleUrl })),
                fudabaGeocoding: FUDABA_GEOCODING_CONFIG,
                idolProfile: parseIdolProfileConfig(process.env),
            },
        };
    } catch (error) {
        await Promise.allSettled(
            objectStorageInfrastructure
                ? [objectStorageInfrastructure.objectCleanup.close()]
                : [],
        );
        await Promise.allSettled([
            namecardNotificationEvents.close(),
            objectStorageInfrastructure?.storage.close?.(),
            cacheServices?.cache.close(),
            Promise.resolve().then(() => mailQueue?.close()),
            story.close(),
            fudaba.close(),
            platform.close(),
            core.close(),
        ]);
        throw error;
    }
}

const lifecycle = createNodeServiceLifecycle(createNodeServices);

export function resolveNodeServices(): Promise<NodeRuntimeServices> {
    return lifecycle.resolve();
}

export async function closeNodeServices(): Promise<void> {
    await lifecycle.close();
}
