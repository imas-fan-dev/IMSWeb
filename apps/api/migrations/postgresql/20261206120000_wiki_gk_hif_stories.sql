-- ims:migration-phase: post-data
-- Standardize the Gakuen Idolmaster (gk) H.I.F story category across all
-- playable idols: unify legacy "HIF" into "H.I.F", place "H.I.F" directly
-- below "STEP3" and above "P卡", and seed placeholder episode cards
-- 【第28话】..【第37话】 without overwriting any existing cards or links.

DO $$
DECLARE
    gk_project_id BIGINT;
    hif_cat_id BIGINT;
    legacy_hif_cat_id BIGINT;
    hif_slug TEXT;
    target_idol RECORD;
BEGIN
    SELECT id INTO gk_project_id
    FROM public.projects
    WHERE code = 'gk';

    IF gk_project_id IS NULL THEN
        RETURN;
    END IF;

    SELECT id INTO hif_cat_id
    FROM public.wiki_categories
    WHERE agency_id = gk_project_id AND name = 'H.I.F';

    SELECT id INTO legacy_hif_cat_id
    FROM public.wiki_categories
    WHERE agency_id = gk_project_id AND name = 'HIF';

    IF hif_cat_id IS NULL THEN
        IF legacy_hif_cat_id IS NOT NULL THEN
            UPDATE public.wiki_categories
            SET name = 'H.I.F',
                storage_slug = CASE
                    WHEN NOT EXISTS (
                        SELECT 1
                        FROM public.wiki_categories c2
                        WHERE c2.agency_id = gk_project_id
                          AND c2.storage_slug = 'h_i_f'
                          AND c2.id <> legacy_hif_cat_id
                    ) THEN 'h_i_f'
                    ELSE storage_slug
                END,
                revision = revision + 1
            WHERE id = legacy_hif_cat_id;

            hif_cat_id := legacy_hif_cat_id;
            legacy_hif_cat_id := NULL;
        ELSE
            hif_slug := CASE
                WHEN NOT EXISTS (
                    SELECT 1
                    FROM public.wiki_categories c2
                    WHERE c2.agency_id = gk_project_id
                      AND c2.storage_slug = 'h_i_f'
                ) THEN 'h_i_f'
                ELSE 'h_i_f_story'
            END;

            INSERT INTO public.wiki_categories
                (agency_id, name, storage_slug, background_eligible)
            VALUES (gk_project_id, 'H.I.F', hif_slug, FALSE)
            RETURNING id INTO hif_cat_id;
        END IF;
    END IF;

    -- Merge any legacy "HIF" assignments/cards into canonical "H.I.F".
    IF legacy_hif_cat_id IS NOT NULL AND legacy_hif_cat_id <> hif_cat_id THEN
        FOR target_idol IN
            SELECT entry_id
            FROM public.wiki_entry_categories
            WHERE project_id = gk_project_id
              AND category_id = legacy_hif_cat_id
        LOOP
            INSERT INTO public.wiki_entry_categories
                (project_id, entry_id, category_id, display_order, show_when_empty)
            SELECT
                gk_project_id,
                target_idol.entry_id,
                hif_cat_id,
                COALESCE(MAX(wec.display_order), -1) + 1,
                TRUE
            FROM public.wiki_entry_categories wec
            WHERE wec.entry_id = target_idol.entry_id
            ON CONFLICT (entry_id, category_id) DO UPDATE
                SET show_when_empty = TRUE;
        END LOOP;

        UPDATE public.wiki_story_cards cards
        SET category_id = hif_cat_id
        WHERE cards.agency_id = gk_project_id
          AND cards.category_id = legacy_hif_cat_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.wiki_story_cards dup
              WHERE dup.agency_id = cards.agency_id
                AND dup.idol_id = cards.idol_id
                AND dup.category_id = hif_cat_id
                AND dup.card_name = cards.card_name
          );

        DELETE FROM public.wiki_entry_categories wec
        WHERE wec.project_id = gk_project_id
          AND wec.category_id = legacy_hif_cat_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.wiki_story_cards cards
              WHERE cards.agency_id = wec.project_id
                AND cards.idol_id = wec.entry_id
                AND cards.category_id = legacy_hif_cat_id
          );

        DELETE FROM public.wiki_categories c
        WHERE c.id = legacy_hif_cat_id
          AND c.agency_id = gk_project_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.wiki_entry_categories wec
              WHERE wec.category_id = c.id
          );
    END IF;

    -- Assign "H.I.F", enforce category order (初 -> N.I.A -> STEP3 -> H.I.F -> P卡),
    -- and ensure episode placeholder cards 【第28话】..【第37话】 for every playable GK idol
    -- whose story has reached H.I.F. Excluded: the teacher 根绪亚纱里, and
    -- 冰渡香名江, whose page starts at エピソード0 and has no N.I.A/STEP3/H.I.F yet.
    -- Read-only use of the compatibility view: it resolves the display name
    -- from the shared catalog, which wiki_entries alone does not hold.
    FOR target_idol IN
        SELECT i.id AS idol_id
        FROM public.idols i
        WHERE i.agency_id = gk_project_id
          AND i.deleted_at IS NULL
          AND i.entry_kind = 'idol'
          AND i.folder_name NOT IN ('neo_asari', 'hiwatari_kanae')
          AND i.name_cn NOT IN ('根绪亚纱里', '冰渡香名江')
    LOOP
        INSERT INTO public.wiki_entry_categories
            (project_id, entry_id, category_id, display_order, show_when_empty)
        SELECT
            gk_project_id,
            target_idol.idol_id,
            hif_cat_id,
            COALESCE(MAX(wec.display_order), -1) + 1,
            TRUE
        FROM public.wiki_entry_categories wec
        WHERE wec.entry_id = target_idol.idol_id
        ON CONFLICT (entry_id, category_id) DO UPDATE
            SET show_when_empty = TRUE;

        -- Two-phase reorder avoids UNIQUE (entry_id, display_order) collisions.
        UPDATE public.wiki_entry_categories
        SET display_order = display_order + 10000
        WHERE project_id = gk_project_id
          AND entry_id = target_idol.idol_id;

        WITH desired AS (
            SELECT
                wec.category_id,
                ROW_NUMBER() OVER (
                    ORDER BY
                        CASE c.name
                            WHEN '初' THEN 0
                            WHEN 'N.I.A' THEN 1
                            WHEN 'STEP3' THEN 2
                            WHEN 'H.I.F' THEN 3
                            WHEN 'P卡' THEN 4
                            ELSE 100
                        END,
                        wec.display_order,
                        c.id
                ) - 1 AS next_order
            FROM public.wiki_entry_categories wec
            JOIN public.wiki_categories c
              ON c.id = wec.category_id
             AND c.agency_id = wec.project_id
            WHERE wec.project_id = gk_project_id
              AND wec.entry_id = target_idol.idol_id
        )
        UPDATE public.wiki_entry_categories wec
        SET display_order = desired.next_order::integer
        FROM desired
        WHERE wec.project_id = gk_project_id
          AND wec.entry_id = target_idol.idol_id
          AND wec.category_id = desired.category_id;

        WITH episodes(ep_num, card_name, ep_order) AS (
            SELECT
                g.n,
                format('【第%s话】', g.n),
                g.n - 28
            FROM generate_series(28, 37) AS g(n)
        )
        INSERT INTO public.wiki_story_cards
            (agency_id, idol_id, category_id, card_name, subtitle, image_file, display_order)
        SELECT
            gk_project_id,
            target_idol.idol_id,
            hif_cat_id,
            episodes.card_name,
            '',
            NULL,
            episodes.ep_order
        FROM episodes
        ON CONFLICT (agency_id, idol_id, category_id, card_name) DO NOTHING;

        -- Keep 【第28话】..【第37话】 ordered cleanly ahead of any custom H.I.F cards.
        WITH ranked_cards AS (
            SELECT
                cards.id,
                ROW_NUMBER() OVER (
                    ORDER BY
                        CASE
                            WHEN cards.card_name ~ '^【第(2[89]|3[0-7])话】$'
                                THEN substring(cards.card_name FROM '(\d+)')::integer
                            ELSE 1000
                        END,
                        cards.display_order,
                        cards.id
                ) - 1 AS next_order
            FROM public.wiki_story_cards cards
            WHERE cards.agency_id = gk_project_id
              AND cards.idol_id = target_idol.idol_id
              AND cards.category_id = hif_cat_id
              AND cards.deleted_at IS NULL
        )
        UPDATE public.wiki_story_cards cards
        SET display_order = ranked_cards.next_order::integer
        FROM ranked_cards
        WHERE cards.id = ranked_cards.id
          AND cards.display_order IS DISTINCT FROM ranked_cards.next_order::integer;
    END LOOP;
END $$;
