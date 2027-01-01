import { wikiStorySourcesJsonSchema } from '@imsweb/contracts/wiki';
import type { Env } from 'hono';
import {
    authorizeWikiWrite,
    cleanupWikiObjects,
    findWikiMutationTarget,
    hasMeaningfulWikiCardName,
    isWikiUniqueViolation,
    optionalWikiCatalogId,
    requiredWikiSourceText,
    singleWikiFile,
    splitStoryUrl,
    resolveWikiStorySources,
    wikiErrorBody,
    wikiJson,
    wikiMessageOf,
    wikiStatusOf,
    writeWikiAudit,
    type WikiServicesResolver
} from '@/domains/content/wiki/handler-support';
import { parseAddWikiStoryRequest } from '@/domains/content/wiki/request';
import type { WikiRouteHandler } from '@/domains/content/wiki/response';
import { parseWikiImageTransform } from '@/domains/content/wiki/image-transform';
import {
    categoryStorageSlug,
    newStoryImageLocation,
    requireWikiServices,
    validateAndConvertStoryImage
} from '@/domains/content/wiki/service';

interface StorySourceInput {
    upName: string;
    videoTitle: string;
    url: string;
    contentTypeId?: number;
    sourcePlatformId?: number;
}

function requiredSourceHttpUrl(value: unknown, label: string): string {
    const normalized = requiredWikiSourceText(value, label, 2048);
    try {
        const parsed = new URL(normalized);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw Object.assign(new Error(`${label}必须是有效的 HTTP 或 HTTPS 地址`), { status: 400 });
        }
        return normalized;
    } catch (error) {
        if ((error as { status?: number })?.status === 400) throw error;
        throw Object.assign(new Error(`${label}必须是有效的 HTTP 或 HTTPS 地址`), { status: 400 });
    }
}

function storySources(fields: Record<string, string>): {
    sources: StorySourceInput[];
    subtitle: string;
} {
    if (!fields.sources_json) {
        const parsedUrl = splitStoryUrl((fields.url ?? '#').trim());
        const validatedUrl = parsedUrl.url === '#'
            ? '#'
            : requiredSourceHttpUrl(parsedUrl.url, '剧情来源链接');
        const rawUp = (fields.up_name ?? '默认UP').trim() || '默认UP';
        if (rawUp.length > 100) {
            throw Object.assign(new Error('投稿者不能超过 100 个字符'), { status: 400 });
        }
        const rawTitle = (fields.video_title ?? '').trim();
        if (rawTitle.length > 500) {
            throw Object.assign(new Error('内容标题不能超过 500 个字符'), { status: 400 });
        }
        return {
            sources: [{
                upName: rawUp,
                videoTitle: rawTitle,
                url: validatedUrl,
                contentTypeId: optionalWikiCatalogId(
                    fields.content_type_id,
                    '内容类型'
                ),
                sourcePlatformId: optionalWikiCatalogId(
                    fields.source_platform_id,
                    '来源平台'
                )
            }],
            subtitle: parsedUrl.subtitle
        };
    }
    let value: unknown;
    try {
        value = JSON.parse(fields.sources_json);
    } catch {
        throw Object.assign(new Error('剧情来源列表不是有效 JSON'), { status: 400 });
    }
    const contract = wikiStorySourcesJsonSchema.safeParse(value);
    if (!contract.success) {
        throw Object.assign(new Error('剧情卡片允许 0 至 20 个来源'), { status: 400 });
    }
    const sources = contract.data.map((source, index) => {
        if (!source || typeof source !== 'object' || Array.isArray(source)) {
            throw Object.assign(new Error(`第 ${index + 1} 个来源无效`), { status: 400 });
        }
        const record = source as Record<string, unknown>;
        return {
            upName: requiredWikiSourceText(record.upName, `第 ${index + 1} 个来源投稿者`, 100),
            videoTitle: requiredWikiSourceText(
                record.videoTitle,
                `第 ${index + 1} 个来源标题`,
                500
            ),
            url: requiredSourceHttpUrl(record.url, `第 ${index + 1} 个来源链接`),
            contentTypeId: optionalWikiCatalogId(
                record.contentTypeId,
                `第 ${index + 1} 个来源内容类型`
            ),
            sourcePlatformId: optionalWikiCatalogId(
                record.sourcePlatformId,
                `第 ${index + 1} 个来源平台`
            )
        };
    });
    const subtitle = (fields.subtitle ?? '').trim();
    if (subtitle.length > 500) {
        throw Object.assign(new Error('剧情备注不能超过 500 个字符'), { status: 400 });
    }
    return { sources, subtitle };
}

export function createHandleAddWikiStory<E extends Env>(
    resolveServices: WikiServicesResolver<E>
): WikiRouteHandler<E> {
    return async (context) => {
        const services = await resolveServices(context);
        const unauthorized = await authorizeWikiWrite(context, services);
        if (unauthorized) return unauthorized;
        requireWikiServices(services, ['story', 'storage', 'images', 'uploads']);
        let createdKey: string | null = null;
        try {
            const upload = await parseAddWikiStoryRequest(context.req.raw, services);
            const fields = upload.fields;
            const imageTransform = parseWikiImageTransform(fields, {
                fit: 'cover',
                focalX: 0.5,
                focalY: 0.5,
                zoom: 1,
                rotation: 0
            });
            const file = singleWikiFile(upload, 'image');
            const coverAssetId = optionalWikiCatalogId(
                fields.cover_asset_id,
                '共享封面素材'
            ) ?? null;
            if (file?.filename && coverAssetId !== null) {
                throw Object.assign(new Error('不能同时上传独立图片并选择共享素材'), {
                    status: 400
                });
            }
            const converted = file?.filename
                ? await validateAndConvertStoryImage(file, services.images!)
                : null;
            const target = await findWikiMutationTarget(
                services,
                (fields.agency ?? '').trim(),
                (fields.idol ?? '').trim()
            );
            if ('error' in target) return target.error;
            const category = (fields.category_name ?? '').trim() || '未分类剧情';
            if (category.length > 100) {
                throw Object.assign(new Error('剧情分类不能超过 100 个字符'), { status: 400 });
            }
            const cardName = (fields.card_name ?? '').trim();
            if (!cardName || !hasMeaningfulWikiCardName(cardName)) {
                throw Object.assign(new Error('卡片名称不能为空'), { status: 400 });
            }
            if (cardName.length > 200) {
                throw Object.assign(new Error('卡片名称不能超过 200 个字符'), { status: 400 });
            }
            const { sources, subtitle } = storySources(fields);
            const resolvedSources = await resolveWikiStorySources(services.story!, sources);
            const categoryRecord = await services.story!.ensureWikiCategory(
                target.agency.id,
                target.idol.id,
                category,
                categoryStorageSlug(category)
            );
            let imageFile: string | null = null;
            if (file?.filename && converted) {
                const location = newStoryImageLocation(
                    target.agency.code,
                    target.idol.folderName,
                    categoryRecord.storage_slug
                );
                createdKey = location.key;
                imageFile = location.imageFile;
                await services.storage!.put(createdKey, converted, { contentType: 'image/webp' });
            }
            await services.story!.insertStoryBatchReturningIds({
                agencyCode: target.agency.code,
                idolId: target.idol.id,
                category,
                cardName,
                subtitle,
                imageFile,
                coverAssetId,
                imageTransform,
                links: resolvedSources
            });
            await writeWikiAudit(
                context,
                services,
                '新增 Wiki 剧情卡片',
                `agency=${target.agency.code};idol_id=${target.idol.id};category=${category};card=${cardName}`
            );
            return wikiJson({ status: 'success', sourceCount: resolvedSources.length });
        } catch (error) {
            if (createdKey) await cleanupWikiObjects(services, [createdKey]);
            const status = wikiStatusOf(error);
            if (status === 413) return wikiJson(wikiErrorBody('上传文件超过大小限制'), 413);
            if (status === 409 || isWikiUniqueViolation(error)) {
                return wikiJson(wikiErrorBody(
                    wikiMessageOf(error, '该卡片已经存在且媒体信息不一致')
                ), 409);
            }
            if (status === 400) {
                return wikiJson(wikiErrorBody(
                    wikiMessageOf(error, '图片内容损坏或无法解码')
                ), 400);
            }
            if (status >= 400 && status < 500) {
                return wikiJson(
                    wikiErrorBody(wikiMessageOf(error, '剧情卡片状态冲突')),
                    status
                );
            }
            return wikiJson(wikiErrorBody('保存剧情失败'), 500);
        }
    };
}
