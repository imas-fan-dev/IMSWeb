import type {
    NamecardCharacterCandidate,
    NamecardCharacterCandidates,
    NamecardCharacterCandidatesQuery,
} from '@imsweb/contracts/fudaba/characters';
import {
    NAMECARD_CHARACTER_CANDIDATE_PAGE_SIZE,
    NAMECARD_CHARACTER_CATEGORIES,
} from '@imsweb/contracts/fudaba/runtime';
import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import { escapeLikePattern } from '@/domains/admin/platform-users/request';
import { namecardCharacterCatalogAgencyView } from '@/domains/community/fudaba/directory/response';
import { namecardCharacterRepository, namecardUnitRepository } from '@/middleware/hono-context';
import type { ValidatedRequestInput } from '@/middleware/request-validation';

type RequestContext = Context<AppEnvironment, string,
    ValidatedRequestInput<'query', NamecardCharacterCandidatesQuery>>;

export async function handleListCharacterCandidates(c: RequestContext): Promise<Response> {
    const { agencyCode, category, query, after } = c.req.valid('query');
    const characters = namecardCharacterRepository(c);
    const units = namecardUnitRepository(c);
    const agencies = await characters.listNamecardCharacterAgencies();
    const agencyId = agencyCode ? agencies.find((agency) => agency.code === agencyCode)?.id : null;
    const payload: NamecardCharacterCandidates = {
        agencies: agencies.map(namecardCharacterCatalogAgencyView),
        categories: [...NAMECARD_CHARACTER_CATEGORIES],
        items: [],
        pageInfo: { hasNextPage: false, nextCursor: null },
    };
    if (agencyId === undefined) return c.json(payload);

    const pattern = query ? `%${escapeLikePattern(query)}%` : null;
    const offset = Number(after ?? 0);
    const unitFilter = { query: pattern, agencyId, memberIds: [], memberCategory: category };
    // One ordered stream: search shortcuts first, regular characters next,
    // fallback entries last. A page can straddle the two repository reads.
    const unitCount = pattern ? await units.countNamecardUnits(unitFilter) : 0;
    const size = NAMECARD_CHARACTER_CANDIDATE_PAGE_SIZE;
    const unitRows = offset < unitCount ? await units.listNamecardUnits({
        ...unitFilter, offset, limit: size + 1,
    }) : [];
    const remaining = size + 1 - unitRows.length;
    const characterRows = remaining > 0 ? await characters.listNamecardCharacterCandidates({
        agencyId,
        category: category ?? null,
        query: pattern,
        offerCrossAgencyFallbacks: pattern !== null && unitCount === 0,
        offset: Math.max(0, offset - unitCount),
        limit: remaining,
    }) : [];
    const visibleUnits = unitRows.slice(0, size);
    const memberIds = [...new Set(visibleUnits.flatMap((unit) =>
        unit.members.map((member) => member.character_id)))];
    const members = new Map(memberIds.length
        ? (await characters.listNamecardCharactersByIds(memberIds)).map((entry) => [entry.id, entry])
        : []);
    const unitItems: NamecardCharacterCandidate[] = visibleUnits.map((unit) => ({
        kind: 'unit',
        unit: {
            id: unit.id,
            nameCn: unit.name_cn,
            nameJa: unit.name_ja,
            members: unit.members.flatMap((member) => {
                const entry = members.get(member.character_id);
                return entry ? [{ id: entry.id, nameCn: entry.name_cn, agencyCode: entry.agency_code }] : [];
            }),
        },
    }));
    const hasNextPage = unitRows.length + characterRows.length > size;
    payload.items = [...unitItems, ...characterRows.slice(0, size - unitItems.length).map((entry) => ({
        kind: 'character' as const,
        character: {
            id: entry.id,
            nameCn: entry.name_cn,
            agencyCode: entry.agency_code,
            agencyName: entry.agency_name,
            isFallback: entry.is_fallback,
        },
    }))];
    payload.pageInfo = { hasNextPage, nextCursor: hasNextPage ? String(offset + size) : null };
    return c.json(payload);
}
