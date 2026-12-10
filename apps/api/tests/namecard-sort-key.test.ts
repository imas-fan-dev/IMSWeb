import assert from 'node:assert/strict';
import { test } from 'vitest';
import { namecardSortKey } from '@/utils/sorting/namecard-sort-key';

test.describe('namecard sort key', () => {
    test('uses an English name as-is', () => {
        assert.deepEqual(namecardSortKey('Amami Haruka', null), {
            key: 'amamiharuka',
            bucket: 0
        });
        // NFKC folds full-width Latin, then whitespace is removed and case lowered.
        assert.deepEqual(namecardSortKey('  Ａｍａｍｉ　Ｈａｒｕｋａ  ', null), {
            key: 'amamiharuka',
            bucket: 0
        });
    });

    test('prefers an English reading over a Japanese name', () => {
        assert.deepEqual(namecardSortKey('天海春香', 'Amami Haruka'), {
            key: 'amamiharuka',
            bucket: 0
        });
    });

    test('romanizes a kana reading', () => {
        assert.deepEqual(namecardSortKey('天海春香', 'アマミ ハルカ'), {
            key: 'amamiharuka',
            bucket: 1
        });
        assert.deepEqual(namecardSortKey('天海春香', 'あまみ はるか'), {
            key: 'amamiharuka',
            bucket: 1
        });
        // jaconv drops the long-vowel mark: シャイニー → SHAINI.
        assert.deepEqual(namecardSortKey('シャイニー', null), {
            key: 'shaini',
            bucket: 1
        });
    });

    test('romanizes a name that starts with kana when no reading exists', () => {
        assert.deepEqual(namecardSortKey('あまみ はるか', null), {
            key: 'amamiharuka',
            bucket: 1
        });
        assert.deepEqual(namecardSortKey('アマミハルカ', null), {
            key: 'amamiharuka',
            bucket: 1
        });
    });

    test('romanizes kana that follows a latin prefix', () => {
        // 英文开头 + 假名尾巴也参与罗马化，不能落进特殊符号桶。
        assert.deepEqual(namecardSortKey('Zheiアマミ', null), {
            key: 'zheiamami',
            bucket: 0
        });
    });

    test('keeps Rin, RinP and Rin P in the same sort key', () => {
        const keys = ['Rin', 'RinP', 'Rin P'].map((name) =>
            namecardSortKey(name, null)
        );
        assert.deepEqual(keys, [
            { key: 'rin', bucket: 0 },
            { key: 'rin', bucket: 0 },
            { key: 'rin', bucket: 0 }
        ]);
    });

    test('ignores the producer P suffix for every script and prefix class', () => {
        for (const [base, withP, withSpacedP] of [
            ['林', '林P', '林 P'],
            ['リン', 'リンP', 'リン P'],
            ['765', '765P', '765 P'],
            ['☆', '☆P', '☆ P']
        ]) {
            assert.deepEqual(
                [
                    namecardSortKey(base, null),
                    namecardSortKey(withP, null),
                    namecardSortKey(withSpacedP, null)
                ],
                Array(3).fill(namecardSortKey(base, null)),
                base
            );
        }
    });

    test('falls back to pinyin for a Chinese name', () => {
        assert.deepEqual(namecardSortKey('天海春香', null), {
            key: 'tianhaichunxiang',
            bucket: 2
        });
    });

    test('falls back to pinyin for traditional Chinese names', () => {
        assert.deepEqual(namecardSortKey('陳奕迅', null), {
            key: 'chenyixun',
            bucket: 2
        });
        assert.deepEqual(namecardSortKey('張學友', null), {
            key: 'zhangxueyou',
            bucket: 2
        });
    });

    test('chains kana romanization into pinyin for mixed scripts', () => {
        // 分桶看首字符：汉字开头归中文桶，假名开头归假名桶。
        assert.deepEqual(namecardSortKey('春香アマミ', null), {
            key: 'chunxiangamami',
            bucket: 2
        });
        assert.deepEqual(namecardSortKey('あまみハルカ', null), {
            key: 'amamiharuka',
            bucket: 1
        });
    });

    test('keeps numbers together and sinks leading symbols and empty names', () => {
        assert.deepEqual(namecardSortKey('☆★', null), {
            key: '1☆★',
            bucket: 3
        });
        assert.deepEqual(namecardSortKey('765', null), {
            key: '0765',
            bucket: 3
        });
        assert.deepEqual(namecardSortKey('3月みかん', null), {
            key: '03月みかん',
            bucket: 3
        });
        // 符号在中间不影响分桶，只有开头是符号才垫底。
        assert.deepEqual(namecardSortKey('A★B', null), {
            key: 'a★b',
            bucket: 0
        });
        assert.deepEqual(namecardSortKey('春香★', null), {
            key: 'chunxiang★',
            bucket: 2
        });
    });

    test('falls back to the group name when the producer name is blank', () => {
        assert.deepEqual(namecardSortKey('', null, '天海春香'), {
            key: 'tianhaichunxiang',
            bucket: 2
        });
        assert.deepEqual(namecardSortKey(null, null, '765プロ'), {
            key: '0765プロ',
            bucket: 3
        });
    });

    test('returns an empty last-bucket key for a blank name', () => {
        assert.deepEqual(namecardSortKey(null, 'アマミ'), {
            key: '2',
            bucket: 3
        });
        assert.deepEqual(namecardSortKey('   ', 'アマミ'), {
            key: '2',
            bucket: 3
        });
        // An empty reading is treated as missing, not as a Latin source.
        assert.deepEqual(namecardSortKey('天海春香', ''), {
            key: 'tianhaichunxiang',
            bucket: 2
        });
    });
});
