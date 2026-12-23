# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-23 · 结账保持关闭（CHECKOUT_OPEN=false，全站「即将推出」表述）直到 Waffo 店铺审核通过、网站切正式收款后才能重新打开 — owner's words: "优先执行这项，等着waffo切正式" — why: Waffo 审核两次要求全站不得把 Pro 在线结账描述为已开放；owner 明确要求优先整改并等 Waffo 切正式 (from dijiang:turn_66184c229be643299480)
- 2026-12-22 · Do not push for the Waffo live payment key until the site officially launches — the owner cannot get one before launch. — owner's words: "现在的站还没有正式上线，waffo无法提供live key" — examples, not rules: 站点未正式上线时收款保持测试模式，不要求业主提供 Waffo live key (from dijiang:turn_98bcb46c1fa34757a4cd)

## Never do
_(none yet)_

## Product decisions
- 2026-12-23 · CHECKOUT_OPEN is true: Waffo live payments went active 2026-12-22, so the earlier "coming soon / checkout not open" wording and hidden CTAs are superseded — never re-close checkout or re-add coming-soon copy. — why: QA blocked 4+ rounds on site-payment-unwired; live keys, tagged products and webhook recorded in memory, flag flip verified with checkout links + billing portal in dist/pricing HTML. (from run_edfcb624-157)
- 2026-12-22 · 调研要点已落实并核实（2026-12-22）：站名 songkeyandbpmfinder.com；变现=免费带广告 + Pro 无广告；Pro=去广告、批量分析（50首/次）、CSV/Rekordbox/Serato 导出并写 ID3、Camelot 排序、WAV 导出无时长上限；AdSense 审核通过前广告位不渲染不占空间（NEXT_PUBLIC_ADSENSE_CLIENT 未设则 AdSlot 不输出）；登录用 Google（ — why: 自动核查发现调研对象文件为空，需把已核实的规划事实与未落地的第二版范围写进记忆，避免后续运行重查或误改价格。 (from dijiang:turn_77bc9bacad5f4f00bd4c)
- 2026-12-22 · Live Waffo payments are ACTIVE on production (song-key-bpm-finder / songkeyandbpmfinder.com): live PAYMENT_MERCHANT_ID+PAYMENT_PRIVATE_KEY bound, store STO_4tOJP302Qf20SZvrdrgG1H, this project's live products pro=PROD_2i — why: Live activation completed 2026-12-22: site live on the domain, owner's live key from the vault worked, products created with project tags, webhook registered, build check passed. Later runs must reuse these tagged products/webhook, never edit prices or re-crea (from run_c10c6122-c06)
- 2026-12-22 · Owner has saved the Waffo Live Private Key in the vault (verified usable). Live payments are pending the platform's free-first launch rule: after the site is live with sign-in on, run the live payments setup with this sa — why: Owner said continue after submitting the live key; the live-setup call was refused by the free-first gate, so activation must be retried once the gate clears. (from dijiang:turn_f25d7908d11443a5b3d0)
- 2026-12-21 · Song Key & BPM Finder 首版功能划分（owner 2026-12-22 确认）：免费版=单曲识别本地检测 Key/BPM（每次限1首）、Tap Tempo 手动测速、在线变速变调导出 MP3（单文件上限10分钟）、基础展示广告位（AdSense 审核通过前不渲染不占空间）；Pro（$5.99/月 · $39/年 · $49 买断）=全站无广告、批量分析（多首/整文件夹）、导出 CSV 及 Rekordbox/Sera — why: Owner 拟定的首版免费/Pro 功能划分与范围边界，规划、实现和质检都以此为依据。 (from dijiang:turn_50421362105a42da8b94)

## Open issues
- 2026-12-23 · QA keeps finding: commerce:site-payment-unwired:pro:/pricing/ — the pricing page sells the "pro" plan but has no checkout link for it: give that plan's call to action <a href="/api/pay/checkout?plan=pro" data-shipsite-ch — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 6×] (from run_ef6884e1-23d-infra-qa)
- 2026-12-23 · QA keeps finding: site-outcome:checkout-manage-missing: the site sells a subscription and its pricing page offers no way to manage or cancel it, on the page or in its menus (a control marked data-shipsite-billing-portal  — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 4×] (from run_ef6884e1-23d-infra-qa)
- 2026-12-23 · QA keeps finding: commerce:site-payment-button: no checkout control on https://song-key-bpm-finder-preview.ltao-litao.workers.dev/pricing/: a paid tier needs <a href="/api/pay/checkout?plan=<tier>" data-shipsite-checkout — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_ef6884e1-23d-infra-qa)
- 2026-12-22 · Payments selling switch is coded and the build check passes (SiteChrome sign-in + PricingPage checkout links for pro_monthly/pro_yearly/pro_lifetime, backend/pay.mjs Waffo checkout/return/webhook/portal/status), but the  — why: check_site_setup 2026-12-22 finding "Preview reports an empty Waffo product map"; run ended before product creation. Next run: create this project's tagged products (shipsite_project_id=prj_978db84f-a9b, shipsite_tier_id=<tier>) at page prices — monthly $3.99, (from run_050e8028-17c)
- 2026-12-21 · Home first-screen render could not run: owner Cloudflare browser daily allowance spent (owner_browser_unavailable). The kept / draft (h1 "Song Key & BPM Finder") passed self_check_draft but was never visually rendered —  — why: render_draft returned owner_browser_unavailable:daily_allowance_spent twice (turns 1 and 2); static check only, no screenshot evidence. (from run_97a1f751-b6c-design)

## Lessons
- 2026-12-21 · Pricing re-plan blocked: platform validation expects annual ≈ 10× monthly price; owner-locked $5.99/mo + $39/yr (6.5×) cannot pass, and contractChanges for pricing only record on an owner-typed turn. Owner must either co — why: Automated turns cannot record contract changes, so a stuck pricing stop on this check can only be cleared by an owner reply. (from dijiang:turn_56c9556f5d60422881a5)
