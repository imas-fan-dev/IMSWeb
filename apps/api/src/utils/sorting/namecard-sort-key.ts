import jaconv from 'jaconv';
import { pinyin as hanziToPinyin } from 'pinyin-pro';

/** 0=英文来源、1=假名罗马音、2=中文拼音、3=数字/特殊符号/空值（永远垫底）。 */
export type NamecardSortBucket = 0 | 1 | 2 | 3;

export interface NamecardSortKey {
    /** 归一化后的比较键：小写、无空白、假名/汉字已罗马化或拼音化。 */
    key: string;
    bucket: NamecardSortBucket;
}

/** 纯拉丁读音：用于判断输入的是不是英文读音。 */
const LATIN_TEXT = /^[a-z][a-z0-9 ._'-]*$/;

/** 平假名与片假名。NFKC 已把半角片假名折成全角。 */
const KANA = /[\u3041-\u30ff\u31f0-\u31ff]/;
const HAN = /\p{Script=Han}/u;

/** NFKC → 合并空白 → 去首尾空白 → 小写。空值一律看成空串。 */
function normalizeText(value: string | null | undefined): string {
    if (typeof value !== 'string') return '';
    return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function compact(text: string): string {
    return text.replace(/\s+/g, '');
}

/**
 * 制作人常用的尾缀 P（Rin / RinP / Rin P）不参与排序比较；但单一字母
 * 名称不能因此变成空键。
 */
function withoutProducerSuffix(key: string): string {
    return key.length > 1 && key.endsWith('p') ? key.slice(0, -1) : key;
}

/**
 * 假名先转罗马音、汉字再转拼音：两个库都只处理自己那类字符，
 * 所以混排字符串直接串联调用即可（「春香アマミ」→「chunxiangamami」）。
 */
function romanize(text: string): string {
    const kana = jaconv.toHebon(jaconv.toHiragana(text));
    // jaconv returns uppercased romaji; the comparison key is always lowercase.
    // pinyin-pro 覆盖简繁两套汉字（繁体字也要参与拼音排序）。
    const han = hanziToPinyin(kana, {
        toneType: 'none',
        type: 'array',
    }).join('');
    return compact(han).toLowerCase();
}

/**
 * PRD §3.1 的排序键阶梯按名称的**第一个字符**分桶：
 * 1. 英文/拉丁字母 → 名称（假名/汉字混排时罗马化）；
 * 2. 假名 → 读音或名称罗马音；
 * 3. 汉字 → 读音或名称拼音；
 * 4. 数字开头 → 数字桶；
 * 5. 特殊符号开头 → 特殊符号桶；
 * 6. 空名称 → 空值桶，排在数字和特殊符号之后。
 *
 * 只有开头是特殊符号才垫底；名称中间出现符号不会改变分桶。数字开头的
 * 名称即使后面混有汉字，也留在数字桶，不能因为汉字拼音而跑到中文桶。
 *
 * `fallbackName` 用于团体名片的制作人名回填：数据库触发器会用团体名称填
 * 制作人名，但写入排序键时可能还没经过触发器，所以用团体名称兜底。
 */
export function namecardSortKey(
    name: string | null | undefined,
    reading: string | null | undefined,
    fallbackName?: string | null
): NamecardSortKey {
    const nameText = normalizeText(name) || normalizeText(fallbackName);
    if (!nameText) return { key: '2', bucket: 3 };

    const first = Array.from(nameText)[0]!;
    if (/^[0-9]$/.test(first)) {
        return { key: `0${compact(nameText)}`, bucket: 3 };
    }
    // 特殊符号开头永远垫底，即使提供了读音；中间符号不参与分桶。
    if (!/^[a-z]$/.test(first) && !KANA.test(first) && !HAN.test(first)) {
        return { key: `1${compact(nameText)}`, bucket: 3 };
    }

    const readingText = normalizeText(reading);
    if (readingText && LATIN_TEXT.test(readingText)) {
        return { key: withoutProducerSuffix(compact(readingText)), bucket: 0 };
    }
    if (readingText) {
        // 读音正常只允许假名 / 英文；万一混进汉字，按拼音归到中文桶。
        const bucket =
            HAN.test(readingText) && !KANA.test(readingText) ? 2 : 1;
        return { key: romanize(readingText), bucket };
    }

    if (/^[a-z]$/.test(first)) {
        // 英文开头但夹杂假名/汉字时仍罗马化比较键；中间符号不改变英文桶。
        return {
            key: withoutProducerSuffix(
                KANA.test(nameText) || HAN.test(nameText)
                    ? romanize(nameText)
                    : compact(nameText)
            ),
            bucket: 0
        };
    }
    if (KANA.test(first)) {
        return { key: romanize(nameText), bucket: 1 };
    }
    return { key: romanize(nameText), bucket: 2 };
}
