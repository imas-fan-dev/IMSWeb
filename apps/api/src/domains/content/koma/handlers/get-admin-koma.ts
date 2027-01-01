import type { KomaSeriesParams } from '@imsweb/contracts/koma';
import type { AppEnvironment } from '@/app';
import { readKomaDocument } from '@/domains/content/koma/content-store';
import { adminKomaOverlay } from '@/domains/content/koma/data';
import type { KomaAdminReadResponse } from '@/domains/content/koma/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';

export async function handleGetAdminKoma(
    c: ValidatedRequestContext<AppEnvironment, 'param', KomaSeriesParams>,
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    const { series } = c.req.valid('param');
    c.header('Cache-Control', 'private, no-store');
    return c.json(
        adminKomaOverlay(
            series,
            await readKomaDocument(storage, series),
        ) satisfies KomaAdminReadResponse,
    );
}
