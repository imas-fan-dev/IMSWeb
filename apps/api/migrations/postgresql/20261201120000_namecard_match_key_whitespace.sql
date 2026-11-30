-- ims:migration-phase: pre-data
-- Auto-match compares a platform display name with a wall card's 制作人名称.
-- Owners type the same name with or without spaces ("深蓝 白" / "深蓝白",
-- including the full-width ideographic space), so the match key drops every
-- whitespace character instead of only trimming the edges.
--
-- The stored names stay untouched: this only decides whether the account gets
-- the "this might be your card" notification.

CREATE OR REPLACE FUNCTION namecard_match_key(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN key = '' THEN ''
        WHEN regexp_replace(key, 'p$', '') = '' THEN key
        ELSE regexp_replace(key, 'p$', '')
    END
    FROM (
        SELECT lower(
            translate(
                regexp_replace(value, '[[:space:]　]+', '', 'g'),
                'Ｐｐ',
                'pp'
            )
        ) AS key
    ) normalised
$$;

COMMENT ON FUNCTION namecard_match_key(text) IS
    'Case-, width-, and whitespace-insensitive producer name with the optional trailing P removed.';
