import type { KomaSeriesParams } from '@imsweb/contracts/koma';
import type { AppEnvironment } from '@/app';
import { readKomaDocument } from '@/domains/content/koma/content-store';
import { publicKomaOverlay } from '@/domains/content/koma/data';
import type { KomaPublicReadResponse } from '@/domains/content/koma/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';

export async function handleGetKoma(
    c: ValidatedRequestContext<AppEnvironment, 'param', KomaSeriesParams>,
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    const { series } = c.req.valid('param');
    c.header('Cache-Control', 'no-cache');
    return c.json(
        publicKomaOverlay(
            series,
            await readKomaDocument(storage, series),
        ) satisfies KomaPublicReadResponse,
    );
}
