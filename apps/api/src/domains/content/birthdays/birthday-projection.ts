import { imagePath } from '@imsweb/contracts/paths';
import type { CatalogBirthdays } from '@imsweb/contracts/catalog';
import type { ObjectStorage } from '@/ports/object-storage';
import type { BirthdayProfileRecord } from '@/ports/repositories/catalog';
import { resolvePublicObjectUrl } from '@/utils/storage/public-object-url';

export async function birthdayProjection(
    profiles: BirthdayProfileRecord[],
    storage?: ObjectStorage,
): Promise<CatalogBirthdays> {
    const selected = new Map<number, BirthdayProfileRecord>();
    for (const profile of profiles) {
        const month = profile.birthMonth;
        const day = profile.birthDay;
        const days =
            month === 2 ? 29 : [4, 6, 9, 11].includes(month ?? 0) ? 30 : 31;
        if (
            profile.category !== 'idol' ||
            profile.isFallback ||
            month === null ||
            day === null ||
            month < 1 ||
            month > 12 ||
            day < 1 ||
            day > days
        )
            continue;
        const current = selected.get(profile.characterId);
        if (!current || profile.profileId === profile.defaultProfileId)
            selected.set(profile.characterId, profile);
    }
    const items = await Promise.all(
        profiles
            .filter((p) => selected.get(p.characterId) === p)
            .map(async (p) => {
                const fallbackUrl = imagePath(
                    `/${encodeURIComponent(p.agency)}/${encodeURIComponent(p.name)}/icon.webp`,
                );
                const imageUrl = p.avatarObjectKey
                    ? storage
                        ? await resolvePublicObjectUrl(
                              storage,
                              p.avatarObjectKey,
                              fallbackUrl,
                          )
                        : fallbackUrl
                    : undefined;
                return {
                    characterId: p.characterId,
                    profileId: p.profileId,
                    projectId: p.projectId,
                    name: p.name,
                    agency: p.agency,
                    color:
                        p.color && /^#[0-9a-f]{6}$/i.test(p.color)
                            ? p.color
                            : '#e684a8',
                    month: p.birthMonth!,
                    day: p.birthDay!,
                    ...(imageUrl
                        ? {
                              imageUrl,
                              ...(p.imageTransform
                                  ? { imageTransform: p.imageTransform }
                                  : {}),
                          }
                        : {}),
                    story: p.story,
                };
            }),
    );
    return {
        success: true,
        items,
    };
}
