import assert from 'node:assert/strict';
import { describe, onTestFinished, test, vi } from 'vitest';
import { createWikiFixture, type WikiFixture } from './fixture';

async function postBilibili(fixture: WikiFixture, input: string) {
    return fixture.app.request('/api/wiki/parse_bilibili', {
        method: 'POST',
        headers: {
            ...await fixture.authHeaders('editor'),
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ url: input })
    });
}

describe('WIKI-02 isolated Bilibili parsing contract', () => {
    test('fake video fetch receives the API URL, user agent and abort signal', async () => {
        const fixture = createWikiFixture();
        let requestedUrl = '';
        let requestedInit: RequestInit | undefined;
        fixture.setFetch((async (input, init) => {
            requestedUrl = String(input);
            requestedInit = init;
            return new Response(JSON.stringify({
                code: 0,
                data: {
                    bvid: 'BV1xx411c7mD',
                    title: '合集标题',
                    pic: 'http://i0.hdslb.com/bfs/archive/cover.jpg#fragment',
                    owner: { name: '测试UP' },
                    pages: [
                        { page: 1, part: '第一话' },
                        { page: 2, part: '第二话' }
                    ]
                }
            }), { headers: { 'Content-Type': 'application/json' } });
        }) as typeof globalThis.fetch);

        const response = await postBilibili(fixture, 'https://www.bilibili.com/video/BV1xx411c7mD?p=2');
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            status: 'success',
            title: '第二话',
            up: '测试UP',
            std_url: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2',
            cover_url: 'https://i0.hdslb.com/bfs/archive/cover.jpg'
        });
        assert.equal(requestedUrl, 'https://api.bilibili.com/x/web-interface/view?bvid=BV1xx411c7mD');
        assert.equal(new Headers(requestedInit?.headers).get('user-agent'), 'Mozilla/5.0');
        assert.ok(requestedInit?.signal instanceof AbortSignal);
        assert.equal(requestedInit?.signal?.aborted, false);
    });

    test('share text containing ML+digits with a BV link parses as a video rather than a favorites folder', async () => {
        const fixture = createWikiFixture();
        let requestedUrl = '';
        fixture.setFetch((async (input) => {
            requestedUrl = String(input);
            return new Response(JSON.stringify({
                code: 0,
                data: {
                    bvid: 'BV1xx411c7mD',
                    title: 'ML10周年活动剧情',
                    pic: 'https://i0.hdslb.com/bfs/archive/ml10.jpg',
                    owner: { name: '百万投稿者' },
                    pages: [{ page: 1, part: '第一话' }, { page: 2, part: '第二话' }]
                }
            }), { headers: { 'Content-Type': 'application/json' } });
        }) as typeof globalThis.fetch);

        const response = await postBilibili(
            fixture,
            '【【ML10周年】活动剧情】 https://www.bilibili.com/video/BV1xx411c7mD/?p=2&share_source=copy_web&from=ml999'
        );
        assert.equal(response.status, 200);
        assert.equal(requestedUrl, 'https://api.bilibili.com/x/web-interface/view?bvid=BV1xx411c7mD');
        assert.deepEqual(await response.json(), {
            status: 'success',
            title: '第二话',
            up: '百万投稿者',
            std_url: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2',
            cover_url: 'https://i0.hdslb.com/bfs/archive/ml10.jpg'
        });
    });

    test('av number parsing falls back to av std_url when upstream omits bvid', async () => {
        const fixture = createWikiFixture();
        let requestedUrl = '';
        fixture.setFetch((async (input) => {
            requestedUrl = String(input);
            return new Response(JSON.stringify({
                code: 0,
                data: {
                    title: '旧版AV视频',
                    pic: '',
                    owner: { name: '老投稿者' },
                    pages: [
                        { page: 1, part: 'P1' },
                        { page: 2, part: 'P2' },
                        { page: 3, part: 'P3' }
                    ]
                }
            }), { headers: { 'Content-Type': 'application/json' } });
        }) as typeof globalThis.fetch);

        const response = await postBilibili(fixture, 'https://www.bilibili.com/video/av80433022?p=3');
        assert.equal(response.status, 200);
        assert.equal(requestedUrl, 'https://api.bilibili.com/x/web-interface/view?aid=80433022');
        assert.deepEqual(await response.json(), {
            status: 'success',
            title: 'P3',
            up: '老投稿者',
            std_url: 'https://www.bilibili.com/video/av80433022?p=3',
            cover_url: ''
        });
    });

    test('rejects when the requested page number does not exist', async () => {
        const fixture = createWikiFixture();
        fixture.setFetch((async () => new Response(JSON.stringify({
            code: 0,
            data: {
                bvid: 'BV1xx411c7mD',
                title: '合集标题',
                pic: 'https://i0.hdslb.com/bfs/archive/cover.jpg',
                owner: { name: '测试UP' },
                pages: [
                    { page: 1, part: '第一话' },
                    { page: 2, part: '第二话' }
                ]
            }
        }), { headers: { 'Content-Type': 'application/json' } })) as typeof globalThis.fetch);

        const response = await postBilibili(fixture, 'https://www.bilibili.com/video/BV1xx411c7mD?p=9');
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            status: 'error',
            msg: '该视频没有第 9 P（共 2 P），请核对链接'
        });
    });

    test('invalid input skips fetch and upstream errors preserve compatible JSON', async () => {
        const invalidFixture = createWikiFixture();
        let calls = 0;
        invalidFixture.setFetch((async () => {
            calls += 1;
            throw new Error('must not be called');
        }) as typeof globalThis.fetch);
        const invalid = await postBilibili(invalidFixture, 'not a Bilibili identifier');
        assert.equal(invalid.status, 200);
        assert.deepEqual(await invalid.json(), {
            status: 'error',
            msg: '未检测到有效的 BV号/av号/收藏夹链接'
        });
        assert.equal(calls, 0);

        const upstreamFixture = createWikiFixture();
        upstreamFixture.setFetch((async (_input, init) => {
            assert.ok(init?.signal instanceof AbortSignal);
            return new Response(JSON.stringify({ code: -400, message: '请求错误' }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }) as typeof globalThis.fetch);
        const upstream = await postBilibili(upstreamFixture, 'BV1xx411c7mD');
        assert.equal(upstream.status, 200);
        assert.deepEqual(await upstream.json(), { status: 'error', msg: '请求错误' });
    });

    test('short links expand through the redirect header without calling the video API', async () => {
        const fixture = createWikiFixture();
        const requests: Array<{ url: string; redirect?: string }> = [];
        fixture.setFetch((async (input, init) => {
            requests.push({ url: String(input), redirect: init?.redirect });
            return new Response(null, {
                status: 302,
                headers: { Location: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2&share_source=copy_link' }
            });
        }) as typeof globalThis.fetch);

        const response = await postBilibili(fixture, '【标题-哔哩哔哩】 https://b23.tv/aXml12b');
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            status: 'success',
            title: '',
            up: '',
            std_url: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2',
            cover_url: ''
        });
        assert.deepEqual(requests, [{ url: 'https://b23.tv/aXml12b', redirect: 'manual' }]);

        const timedFixture = createWikiFixture();
        timedFixture.setFetch((async () => new Response(null, {
            status: 302,
            headers: { Location: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=83&share_source=copy_link' }
        })) as typeof globalThis.fetch);
        const timedResponse = await postBilibili(timedFixture, 'https://b23.tv/tImEd12');
        assert.equal(timedResponse.status, 200);
        assert.deepEqual(await timedResponse.json(), {
            status: 'success',
            title: '',
            up: '',
            std_url: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=83',
            cover_url: ''
        });
    });

    test('short links that do not lead to a B站 video are rejected', async () => {
        const answer = async (upstream: Response) => {
            const fixture = createWikiFixture();
            fixture.setFetch((async () => upstream) as typeof globalThis.fetch);
            const response = await postBilibili(fixture, 'https://b23.tv/AbC123x');
            return { status: response.status, body: await response.json() };
        };
        const redirect = (location: string) =>
            new Response(null, { status: 302, headers: { Location: location } });

        for (const location of [
            'https://live.bilibili.com/123',
            'https://bilibili.com.evil.example/video/BV1xx411c7mD',
            '/video/BV1xx411c7mD'
        ]) {
            assert.deepEqual(await answer(redirect(location)), {
                status: 200,
                body: { status: 'error', msg: '短链接没有指向视频或收藏夹' }
            });
        }
        assert.deepEqual(await answer(Response.json({ code: -404 })), {
            status: 200,
            body: { status: 'error', msg: '短链接无效或已失效' }
        });
        assert.deepEqual(await answer(new Response('blocked', { status: 412 })), {
            status: 502,
            body: { status: 'error', msg: '解析请求失败' }
        });
    });

    test('the five-second timeout aborts injected fetch and maps to the legacy gateway error', async () => {
        // Fake only setTimeout, mirroring the previous runner's narrowed
        // `{ apis: ['setTimeout'] }` mock. Date and performance stay real so
        // the JWT expiry check keeps reading the wall clock.
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        onTestFinished(() => {
            vi.useRealTimers();
        });
        const fixture = createWikiFixture();
        let resolveFetchStarted!: (signal: AbortSignal) => void;
        const fetchStarted = new Promise<AbortSignal>((resolve) => {
            resolveFetchStarted = resolve;
        });
        fixture.setFetch((async (_input, init) => {
            const signal = init?.signal;
            assert.ok(signal instanceof AbortSignal);
            return new Promise<Response>((_resolve, reject) => {
                signal.addEventListener(
                    'abort',
                    () => reject(new DOMException('aborted', 'AbortError')),
                    { once: true }
                );
                resolveFetchStarted(signal);
            });
        }) as typeof globalThis.fetch);

        const pending = postBilibili(fixture, 'BV1xx411c7mD');
        const signal = await fetchStarted;
        assert.equal(signal.aborted, false);
        vi.advanceTimersByTime(4999);
        assert.equal(signal.aborted, false);
        vi.advanceTimersByTime(1);
        assert.equal(signal.aborted, true);

        const response = await pending;
        assert.equal(response.status, 502);
        assert.deepEqual(await response.json(), { status: 'error', msg: '解析请求失败' });
    });
});
