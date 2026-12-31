-- ims:migration-phase: post-data
-- Add the Gakuen Idolmaster (gk) story page for 冰渡香名江 (hiwatari_kanae),
-- the page 20261206120000_wiki_gk_hif_stories already anticipates: it starts at
-- エピソード0 and has no N.I.A/STEP3/H.I.F yet.
--
-- Insert-only for story data. The page binds to her existing shared character
-- profile; no character is created. Nothing happens when that profile is
-- missing or when any page for her already exists, visible or not. Covers and
-- the avatar live in object storage and are uploaded from the admin afterwards.

CREATE TEMP TABLE gk_kanae_story_seed (
    category_order INTEGER NOT NULL,
    category_name TEXT NOT NULL,
    card_order INTEGER NOT NULL,
    card_name TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    up_name TEXT NOT NULL,
    video_title TEXT NOT NULL,
    url TEXT NOT NULL
) ON COMMIT DROP;

INSERT INTO gk_kanae_story_seed VALUES
    (0, 'エピソード0', 0, '【エピソード0 #01】', '', '学园偶像大师同好会',
     '冰渡香名江 Episode:0 #01',
     'https://www.bilibili.com/video/BV1anWH6rEbs'),
    (0, 'エピソード0', 1, '【エピソード0 #02】', '', '学园偶像大师同好会',
     '冰渡香名江 Episode:0 #02',
     'https://www.bilibili.com/video/BV1YJWH6GEpY'),
    (0, 'エピソード0', 2, '【エピソード0 #03】', '', '学园偶像大师同好会',
     '冰渡香名江 Episode:0 #03',
     'https://www.bilibili.com/video/BV1QrWn6MEAx'),
    (0, 'エピソード0', 3, '【エピソード0 #04】', '', '学园偶像大师同好会',
     '冰渡香名江 Episode:0 #04',
     'https://www.bilibili.com/video/BV1CZWn64EEb'),
    (0, 'エピソード0', 4, '【エピソード0 #05】', '', '学园偶像大师同好会',
     '冰渡香名江 Episode:0 #05',
     'https://www.bilibili.com/video/BV1KNW86RE9a'),
    (1, '初', 0, '【第1话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第一话',
     'https://www.bilibili.com/video/BV1oqWf6sESb'),
    (1, '初', 1, '【第2话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第二话',
     'https://www.bilibili.com/video/BV17qWf6xE7L'),
    (1, '初', 2, '【第3话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第三话',
     'https://www.bilibili.com/video/BV1c8Wf6cE93'),
    (1, '初', 3, '【第4话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第四话',
     'https://www.bilibili.com/video/BV1c8Wf6cE6q'),
    (1, '初', 4, '【第5话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第五话',
     'https://www.bilibili.com/video/BV1c8Wf6cE7L'),
    (1, '初', 5, '【第6话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第六话',
     'https://www.bilibili.com/video/BV1c8Wf6cEsr'),
    (1, '初', 6, '【第7话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第七话',
     'https://www.bilibili.com/video/BV1c8Wf6cEnc'),
    (1, '初', 7, '【第8话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第八话',
     'https://www.bilibili.com/video/BV1c8Wf6cEiy'),
    (1, '初', 8, '【第9话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第九话',
     'https://www.bilibili.com/video/BV1c8Wf6cEp5'),
    (1, '初', 9, '【第10话】', '', '学园偶像大师同好会',
     '【学园偶像大师 好感度剧情】冰渡香名江 第十话',
     'https://www.bilibili.com/video/BV1w8Wf6cEuc'),
    (1, '初', 10, '【TE】', '', 'rnd_id_473',
     '【中字】冰渡香名江「初」全结局剧情 (True End & A~E End)',
     'https://www.bilibili.com/video/BV19xsF6QEeR'),
    (2, 'P卡', 0, '【メタモルフォーゼ】', '', '学园偶像大师同好会',
     '【角色卡剧情】冰渡香名江「蜕变」',
     'https://www.bilibili.com/video/BV1X2Wf6EESF'),
    (3, '生日剧情', 0, '【制作人生日】', 'プロデューサー誕生日', '鱼_Yuuuuu',
     '【熟肉】冰渡香名江 制作人生日剧情',
     'https://www.bilibili.com/video/BV1PBsr6REMy');

DO $$
DECLARE
    gk_project_id BIGINT;
    profile_ids BIGINT[];
    kanae_profile_id BIGINT;
    kanae_entry_id BIGINT;
    story_type_id BIGINT;
    bilibili_id BIGINT;
    created_links INTEGER;
BEGIN
    SELECT id INTO gk_project_id
    FROM public.projects
    WHERE code = 'gk';

    IF gk_project_id IS NULL THEN
        RETURN;
    END IF;

    SELECT array_agg(p.id) INTO profile_ids
    FROM public.catalog_character_project_profiles p
    JOIN public.catalog_characters c ON c.id = p.character_id
    WHERE p.project_id = gk_project_id
      AND c.deleted_at IS NULL
      AND NOT p.is_fallback
      AND (p.name_cn = '冰渡香名江' OR p.name_ja = '氷渡香名江');

    -- Partial installations have no such character. Do not invent one.
    IF profile_ids IS NULL THEN
        RETURN;
    END IF;
    IF cardinality(profile_ids) > 1 THEN
        RAISE EXCEPTION 'Ambiguous gk character profile for 冰渡香名江: %', profile_ids;
    END IF;
    kanae_profile_id := profile_ids[1];

    -- Leave any maintained page alone, including hidden and soft-deleted ones.
    IF EXISTS (
        SELECT 1
        FROM public.wiki_entries e
        WHERE e.project_id = gk_project_id
          AND (e.character_profile_id = kanae_profile_id
               OR e.storage_slug = 'hiwatari_kanae'
               OR e.local_name_cn = '冰渡香名江')
    ) THEN
        RETURN;
    END IF;

    SELECT id INTO STRICT story_type_id
    FROM public.wiki_story_content_types
    WHERE name = '剧情';
    SELECT id INTO STRICT bilibili_id
    FROM public.wiki_story_source_platforms
    WHERE name = 'Bilibili';

    -- A bound page shows the profile's color, so fill it only when it is empty.
    -- The same applies to her birthday; maintained values always win.
    UPDATE public.catalog_character_project_profiles
    SET representative_color = COALESCE(representative_color, '#0db384'),
        birth_month = CASE WHEN birth_month IS NULL THEN 8 ELSE birth_month END,
        birth_day = CASE WHEN birth_month IS NULL THEN 20 ELSE birth_day END,
        revision = revision + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = kanae_profile_id
      AND (representative_color IS NULL OR birth_month IS NULL);

    INSERT INTO public.wiki_entries
        (project_id, character_profile_id, local_name_cn, storage_slug,
         local_accent_color, text_color, entry_kind, display_order)
    SELECT
        gk_project_id,
        kanae_profile_id,
        '冰渡香名江',
        'hiwatari_kanae',
        '#0db384',
        '#ffffff',
        'idol',
        COALESCE(MAX(e.display_order) + 1, 0)
    FROM public.wiki_entries e
    WHERE e.project_id = gk_project_id
    RETURNING id INTO kanae_entry_id;

    INSERT INTO public.wiki_navigation_group_entries
        (project_id, navigation_group_id, entry_id, display_order)
    SELECT
        gk_project_id,
        g.id,
        kanae_entry_id,
        COALESCE((
            SELECT MAX(members.display_order) + 1
            FROM public.wiki_navigation_group_entries members
            WHERE members.navigation_group_id = g.id
        ), 0)
    FROM public.wiki_navigation_groups g
    WHERE g.project_id = gk_project_id
      AND g.code = 'hatsuboshi-gakuen';

    -- Reuse the project's categories by name; create only the missing ones.
    INSERT INTO public.wiki_categories
        (agency_id, name, storage_slug, background_eligible)
    SELECT
        gk_project_id,
        wanted.name,
        CASE
            WHEN EXISTS (
                SELECT 1
                FROM public.wiki_categories taken
                WHERE taken.agency_id = gk_project_id
                  AND taken.storage_slug = wanted.slug
            ) THEN 'kanae_' || wanted.slug
            ELSE wanted.slug
        END,
        FALSE
    FROM (VALUES
        ('エピソード0', 'episode_0'),
        ('初', 'hajime'),
        ('P卡', 'pcard'),
        ('生日剧情', 'birthday_story')
    ) AS wanted(name, slug)
    ON CONFLICT (agency_id, name) DO NOTHING;

    INSERT INTO public.wiki_entry_categories
        (project_id, entry_id, category_id, display_order, show_when_empty)
    SELECT DISTINCT
        gk_project_id,
        kanae_entry_id,
        c.id,
        seed.category_order,
        TRUE
    FROM gk_kanae_story_seed seed
    JOIN public.wiki_categories c
      ON c.agency_id = gk_project_id
     AND c.name = seed.category_name;

    INSERT INTO public.wiki_story_cards
        (agency_id, idol_id, category_id, card_name, subtitle, image_file, display_order)
    SELECT
        gk_project_id,
        kanae_entry_id,
        c.id,
        seed.card_name,
        seed.subtitle,
        NULL,
        seed.card_order
    FROM gk_kanae_story_seed seed
    JOIN public.wiki_categories c
      ON c.agency_id = gk_project_id
     AND c.name = seed.category_name
    ORDER BY seed.category_order, seed.card_order;

    INSERT INTO public.wiki_story_links
        (agency_id, card_id, up_name, video_title, url,
         content_type_id, source_platform_id, display_order)
    SELECT
        gk_project_id,
        cards.id,
        seed.up_name,
        seed.video_title,
        seed.url,
        story_type_id,
        bilibili_id,
        0
    FROM gk_kanae_story_seed seed
    JOIN public.wiki_categories c
      ON c.agency_id = gk_project_id
     AND c.name = seed.category_name
    JOIN public.wiki_story_cards cards
      ON cards.agency_id = gk_project_id
     AND cards.idol_id = kanae_entry_id
     AND cards.category_id = c.id
     AND cards.card_name = seed.card_name
    ORDER BY seed.category_order, seed.card_order;

    GET DIAGNOSTICS created_links = ROW_COUNT;
    IF created_links <> (SELECT COUNT(*) FROM gk_kanae_story_seed) THEN
        RAISE EXCEPTION 'Expected every 冰渡香名江 story to keep its link, got %', created_links;
    END IF;

    UPDATE public.wiki_project_settings
    SET layout_revision = layout_revision + 1
    WHERE project_id = gk_project_id;
END $$;
