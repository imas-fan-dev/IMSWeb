import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { idolProfilePath } from '@imsweb/contracts/paths';
import { resolveFrontendRoute } from '@/routing/frontend-route-policy';

describe('resolveFrontendRoute', () => {
    const frontendFiles = new Set(['index.html', '__spa-fallback.html']);

    it('routes idol profile paths to the Hono server instead of SPA fallback', () => {
        for (const pathname of [
            idolProfilePath(),
            `${idolProfilePath()}/`,
            idolProfilePath('/profile'),
            idolProfilePath('/sc/idol'),
            idolProfilePath('/web/common/archive.js'),
            idolProfilePath('/images/sc/sakuragi_mano/card.webp'),
        ]) {
            assert.deepEqual(
                resolveFrontendRoute({ method: 'GET', pathname }, frontendFiles),
                { kind: 'server' },
                pathname,
            );
        }
    });
});
