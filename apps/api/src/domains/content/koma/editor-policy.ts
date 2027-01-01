import type { KomaErrorResponse } from '@imsweb/contracts/koma';
import type { MiddlewareHandler } from 'hono';
import type { AppEnvironment } from '@/app';

export const komaEditors: MiddlewareHandler<AppEnvironment> = async (
    c,
    next,
) => {
    const dept = c.get('backofficeUser')?.dept;
    if (dept !== 'op' && dept !== 'editor') {
        return c.json(
            { error: '无权管理四格漫画' } satisfies KomaErrorResponse,
            403,
        );
    }
    await next();
};
