import type { CacheServices } from "@/ports/cache";
import type { FudabaMapProviderConfig } from '@imsweb/contracts/fudaba/map-delivery';
import type {
    PlatformEmailDeliveryQueue,
    PlatformEmailJobPayloadCipher,
    PlatformEmailResendPolicyCache,
    PlatformEmailResendPolicyReader,
} from "@/ports/email-delivery";
import type { EmailServices } from "@/ports/email";
import type { HttpServices } from "@/ports/http";
import type { MediaServices } from "@/ports/media";
import type { ObjectStorageServices } from "@/ports/object-storage";
import type { NamecardNotificationEvents } from "@/ports/namecard-notification-events";
import type { OAuthServices } from "@/ports/oauth";
import type { RepositoryServices } from "@/ports/repositories";
import type { IdolProfileTemplateServices } from "@/ports/idol-profile-templates";
import type { StationMessageDispatchRunner } from "@/ports/station-message-dispatch";
import type { SecurityServices } from "@/ports/security";

export interface FudabaGeocodingRuntimeConfig {
    enabled: boolean;
    endpoint: string;
    userAgent: string;
    countryCodes: string;
}

/** 偶像个人介绍（/idols）的同域配置；由 runtime 从环境变量解析。 */
export interface IdolProfileRuntimeConfig {
    infoHomeUrl: string;
    storyDetailBaseUrl: string;
    disableOutboundNavigation: boolean;
    /** 含 `{catalog_id}` 的名片墙地址模板；空字符串表示不输出 namecard_url。 */
    namecardWallUrlTemplate: string;
}

export interface NodeRuntimeConfig {
    cookieSecure: boolean;
    storyMaxUploadBytes: number;
    sitePackageMaxUploadBytes: number;
    clientAddressSource: "direct" | "nginx";
    fudabaPublicReadEnabled: boolean;
    fudabaWriteEnabled: boolean;
    fudabaMessageCreateEnabled: boolean;
    fudabaMapEnabled: boolean;
    /** Explicit provider configurations used to bootstrap the managed collection. */
    fudabaMapSources: FudabaMapProviderConfig[];
    fudabaGeocoding: FudabaGeocodingRuntimeConfig;
    idolProfile: IdolProfileRuntimeConfig;
}

export interface RuntimeHealth {
    check(): Promise<void>;
}

export interface RuntimeServices
    extends Partial<CacheServices>,
        Partial<EmailServices>,
        Partial<HttpServices>,
        Partial<IdolProfileTemplateServices>,
        Partial<MediaServices>,
        Partial<ObjectStorageServices>,
        Partial<OAuthServices>,
        Partial<RepositoryServices>,
        Partial<SecurityServices> {
    fetch?: typeof globalThis.fetch;
    health?: RuntimeHealth;
    platformEmailDeliveryQueue?: PlatformEmailDeliveryQueue;
    platformEmailJobPayloadCipher?: PlatformEmailJobPayloadCipher;
    platformEmailResendPolicyCache?: PlatformEmailResendPolicyCache;
    platformEmailResendPolicy?: PlatformEmailResendPolicyReader;
    namecardNotificationEvents?: NamecardNotificationEvents;
    stationMessageRunner?: StationMessageDispatchRunner;
    config?: Partial<NodeRuntimeConfig>;
}

export interface NodeRuntimeServices
    extends CacheServices,
        EmailServices,
        HttpServices,
        IdolProfileTemplateServices,
        MediaServices,
        ObjectStorageServices,
        OAuthServices,
        RepositoryServices,
        SecurityServices {
    fetch: typeof globalThis.fetch;
    health: RuntimeHealth;
    platformEmailDeliveryQueue: PlatformEmailDeliveryQueue;
    platformEmailJobPayloadCipher: PlatformEmailJobPayloadCipher;
    platformEmailResendPolicyCache?: PlatformEmailResendPolicyCache;
    platformEmailResendPolicy: PlatformEmailResendPolicyReader;
    closeMailQueue?: () => void;
    namecardNotificationEvents: NamecardNotificationEvents & { drain(): void; close(): Promise<void> };
    stationMessageRunner: StationMessageDispatchRunner;
    config: NodeRuntimeConfig;
}

export type ResolveServices<Bindings extends object = Record<string, unknown>> =
    (env: Bindings) => RuntimeServices | Promise<RuntimeServices>;
