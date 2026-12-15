-- 新功能公告 (主页广告位, migration 0044): a banner on the home page when a feature ships.
-- Not a migration: copy it into the Supabase SQL Editor, change the lines marked ←, run.
-- System ads need no review and go up at once; the home page shows at most 2 of them at a time.
--
--   palette: festive / sport / coral / ocean / dusk  (platinum is the champion's)
--   link:    a path on the site, e.g. /plaza?type=poll  (never another site)
--   title:   at most 40 characters; line: at most 60
--
-- To take one down early: update public.home_ads set status = 'removed' where id = '…';

insert into public.home_ads (kind, org, title, line, link, palette, show_from, show_to, status)
values (
  'notice', 'system',
  '请求广场可以发投票了',                          -- ← title
  '单选、多选都行，投完一键出统计图',              -- ← one line
  '/plaza?type=poll',                              -- ← where 「去试试」 goes
  'coral',                                         -- ← palette
  (now() at time zone 'Asia/Shanghai')::date,      -- shown from today (Beijing)
  (now() at time zone 'Asia/Shanghai')::date + 6,  -- ← until: + 6 = 7 days in all
  'approved'
)
returning id, title, show_from, show_to;
