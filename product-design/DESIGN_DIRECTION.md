# Design Direction（設計方向）

## Direction Summary（方向摘要）

每天早上一份懶洋洋的手寫小報：Steven 打開就先讀到「有幾間新的」，下面是一份清單，符合條件的一列一間、新的在前，收藏時在原地展開打星寫備註。

| Item | Answer |
| --- | --- |
| Design concept | 每天早上一份手寫小報：先用一句話說有幾間新的，下面一份清單，新的在前 |
| Chosen from | `direction-comparison.html` › 方向 C「今天的小報」（未混其他方向） |
| Confirmed | 2026-12-11，PM（Steven）in the conversation |
| Themes | light only（PM 決定：白底黃圓點是 app 的個性，深色之後再說） |
| Designer check | none: the team has no designer |

## Concept And Signature（概念與識別點）

| Item | Answer | Confirmation |
| --- | --- | --- |
| Design concept | 每天早上一份手寫小報：先用一句話說有幾間新的，下面一份清單，符合條件的一列一間、新的在前，可以換排序（2026-12-18 起不再按地區分組：只看南港車站一帶） | confirmed |

### Intended Feel（想要的感覺）

| Word | Meaning for this audience | Moves | Reason |
| --- | --- | --- | --- |
| 懶洋洋可愛、日式的可愛放鬆感（PM 原話：「白色底搭配黃色圓點，懶洋洋可愛，有許多可愛的小細節」） | 打開不緊張、不被催；一兩分鐘就看完今天的，想慢慢看也可以 | 1. 白底上疏落的蜂蜜黃圓點只在背景，組與列是純白面；2. 開頭一句話用圓體（粉圓）、語氣放鬆（「慢慢看」）；3. 暖色中性色（neutral 帶蜂蜜色相）；4. 微圓的形狀：組 12、標籤 8、按鈕全圓；5. 動效平穩偏慢、不回彈、原地展開 | 1–2：PM 參考與第一印象；3：研究（Roughly：可愛放在手感與細節，不靠角色）；4：手機觸控、親切；5：使用情境是空檔慢慢看，不需要搶眼 |

### Signature Elements（識別點）

| Signature element | Appears | Never appears | Source or audience reason | Confirmation |
| --- | --- | --- | --- | --- |
| 小報開頭句：一句粉圓大字回答「有幾間新的」（2026-12-25 起不寫「今天」），上面蓋一個日期小章（例「12/11（五）早上」） | 找房清單頂端（每天的第一個畫面） | 詳細頁、比較頁、設定、任何表單 | 核心任務 1 是收到推播後快速知道「今天有什麼」；PM 的第一印象（日式、放鬆） | confirmed |
| （2026-12-18 拿掉）地區組標題與數量：每組寫「N 間新的」，連 0 間也寫 | 不再出現 | 所有畫面 | PM 只看南港車站一帶，不需要用地區分類；「沒新東西」由開頭句回答 | confirmed |

## Design Principles（設計原則）

這些原則用來決定文件沒寫到的情況；兩條衝突時，排在前面的優先。

| # | Principle | Chooses … over … | Audience, task, or evidence reason | Decides, for example | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 1 | 卡片上就決定 | 在清單上直接收藏或不要，勝過先點進詳細頁 | 使用情境是收到推播後一兩分鐘的空檔（`PRODUCT_BRIEF.md` › Target Users） | 收藏與不要按鈕放在每一列上，不放在詳細頁裡 | confirmed |
| 2 | 可愛在旁邊，數字在中間 | 圓點和小細節只在背景與留白，租金、坪數、樓層永遠在純白面上清楚可讀；放棄滿版插圖 | 第一印象要可愛，但核心任務是讀數字做決定 | 圓點不鋪到組與列底下 | confirmed |
| 3 | 先做，再復原 | 收藏、不要立即生效並附「復原」，勝過跳確認視窗 | 每天多次快速篩選；「不要」不刪除只變淡（`PRODUCT_BRIEF.md` › Core Tasks） | 按不要 → 該列變淡、沉到清單最後，底部出現「復原」小條 | confirmed |
| 4 | 沒新東西就安靜 | 只在新物件與收藏下架時出聲，不做未讀紅點、提醒或催促；放棄提醒回訪 | 不急、慢慢看、懶洋洋的感覺（`PRODUCT_BRIEF.md` › Product Purpose） | 收藏了 5 間還沒看，不提醒 | confirmed |
| 5 | 照 591 的寫法 | 元/月、坪、5F/12F、頂樓加蓋照 591 原文，勝過自創說法 | 使用者每天讀 591；研究的領域慣例（`PRODUCT_BRIEF.md` › Domain Conventions） | 樓層寫「頂樓加蓋/6F」，不寫「頂樓」 | confirmed |

## Design Decisions（設計決策）

| # | Decision | Answer | Source or audience reason | Confirmation |
| --- | --- | --- | --- | --- |
| 1 | Genre | 手機個人工具：每天看一份新物件小報，快速收藏或不要，偶爾比較 | `PRODUCT_BRIEF.md` › Core Tasks | confirmed |
| 2 | Content | 物件列：左邊第一張照片小方圖（約 56×56）、租金（元/月）、坪、樓層、格局、離南港車站距離（沒座標時寫最近捷運站）、屋主/仲介、可開伙、「對外窗要問」「位置要查」、「新」「2房」「已下架」標記；每天約 0–10 間新的，一份清單；最長是 591 的長標題（截斷一行），最空是「0 間新的」 | 591 列表資料（研究）；PM 找房條件 | confirmed |
| 3 | Hierarchy | 先讀開頭一句（幾間新的），再讀每列的租金；排序在清單上方一排小膠囊，選中的才填色 | 核心任務 1：先知道有沒有新的，再決定看哪一間 | confirmed |
| 4 | Density | See Density Profile | | confirmed |
| 5 | Type | See Material Design 3 Token Plan › Typescale | | confirmed |
| 6 | Color roles | See Material Design 3 Token Plan › System Color Roles | | confirmed |
| 7 | Surface | See Material Design 3 Token Plan › Surface And Elevation | | confirmed |
| 8 | Motion | See Material Design 3 Token Plan › Motion | | confirmed |

## Density Profile（密度）

| Item | Answer |
| --- | --- |
| Density level | regular（偏緊：用列，不用卡片） |
| Audience or task reason | 一兩分鐘的空檔要一眼看完今天所有新物件；列比卡片矮，首屏看得到開頭句和前四列 |
| Confirmation | confirmed |

| Value | Setting | Material Design 3 term | Audience or task reason | Confirmation |
| --- | --- | --- | --- | --- |
| Spacing scale | 4px 基準；2xs 4、xs 8、sm 12、md 16、lg 20、xl 24、2xl 32 | 2xs–2xl | 小螢幕上的三層距離 | confirmed |
| Gap between related elements | 8px | gap-stack-xs | 一列內兩行資料要像一體 | confirmed |
| Gap between sections | 12px（排序與清單之間）；開頭句與下面之間 24px | gap-stack-sm / xl | 開頭句、排序、清單靠近，首屏多看幾列 | confirmed |
| Body text size / line height | 14 / 20 | body-medium | 列是單行資料；長句（備註）用 1.6 以上行高 | confirmed |
| Maximum content width | 全寬（手機）；寬螢幕時 480px 置中 | — | 只用手機；電腦打開不拉寬 | unconfirmed |
| Primary items visible in first viewport | 開頭句＋排序＋4 列（390 寬） | — | 範例資料在比較頁實測 | confirmed |
| Component height density | 預設；觸控目標至少 48×48 | M3 density scale 0 | 單手觸控；比較頁草圖的收藏鈕約 28px 高，正式版要放大到 48 | confirmed |
| Layout margins | 16px | compact window margins | 手機 | confirmed |

## Material Design 3 Token Plan（Token 計畫）

| Item | Answer |
| --- | --- |
| Token system in the target | none（尚無程式碼；技術選 Next.js，token 以 CSS 變數實作） |
| Naming | `--md-ref-*` / `--md-sys-*` / `--md-comp-*` |
| Figma naming | no Figma file |
| Palette source | uiux-director color-check.mjs (approximation), 2026-12-11：`palette --primary #E0A63A --tertiary #7FA36B`；2026-12-18 加 `--extra liability=#6E8CA6` |

### Key Colors（關鍵色）

| Key color | Value | Source or audience reason | Confirmation |
| --- | --- | --- | --- |
| primary | #E0A63A（蜂蜜黃） | PM 參考：拉拉熊的暖色、白底黃圓點；沒有品牌素材，從參考推得 | confirmed |
| secondary | derived from primary | | confirmed |
| tertiary | #7FA36B（葉子綠），只用於「新」標籤 | 讓新物件一眼跳出，與蜂蜜黃分開 | confirmed |
| neutral | derived（帶蜂蜜色相的暖灰） | 暖色中性色，不用純灰 | confirmed |
| neutral-variant | derived | | confirmed |
| error | derived | | confirmed |
| liability（擴充） | #6E8CA6（灰藍），只用於記帳的負債段落 | 「有的」是暖色、「欠的」是冷色；紅色只留給錯誤，蜂蜜黃底已代表已收藏 | confirmed |

蜂蜜黃本身配白字只有 2.17:1、對淺色面 2.06:1，不能當按鈕色：按鈕與日期章用 primary tone 40 #7D5700（白字 6.49:1），蜂蜜黃系只用在圓點（tone 87 #FFD392）與 primary-container。

### System Color Roles（系統色角色）

| Role | Light value or alias | Dark value or alias | Meaning in this product | Confirmation |
| --- | --- | --- | --- | --- |
| primary | #7D5700（primary 40） | — | 每區唯一的主要動作（收藏已選狀態、儲存備註）、日期章、目前導覽項；不用在標題或裝飾 | confirmed |
| on-primary | #FFFFFF | — | 6.49:1 | confirmed |
| primary-container | #FFDDAF（primary 90） | — | 已收藏的列底、選取狀態 | confirmed |
| on-primary-container | #261900 | — | 13.27:1 | confirmed |
| surface | #FFFFFF（surface-container-lowest）；圓點畫在 surface 上 | — | 組與列的純白面 | confirmed |
| surface-container | #F5EDE2 | — | 照片佔位、次要區塊 | unconfirmed |
| on-surface | #201B13 | — | 內文，對白 17.11:1 | confirmed |
| on-surface-variant | #4E453B | — | 次要字，對白 9.38:1 | confirmed |
| outline-variant | #CFC5B8 | — | 組框線、分隔 | confirmed |
| error | #B4271F | — | 只用於錯誤（抓取失敗等）；不用於「已下架」或「超過預算」 | unconfirmed |

### Extension Roles（擴充角色）

| Role | Value or alias | Domain meaning | Source | Confirmation |
| --- | --- | --- | --- | --- |
| dot | #FFD392（primary 87） | 背景圓點，純裝飾 | PM 第一印象 | confirmed |
| new / on-new | tertiary-container #C8EEB1 / #102000（13.28:1） | 「新」標籤（最近一個 08:00 之後找到的物件） | 比較頁 C | confirmed |
| delisted | inverse-surface #352F28 / inverse-on-surface #F8EFE5（11.63:1）＋文字「已下架」 | 物件已從 591 消失 | 比較頁 C；研究：已下架要明確標示 | confirmed |
| over-budget | on-surface-variant 文字＋ⓘ 圖示「加起來超過 18,000」 | 租金＋額外費用超過上限的提醒；不用 error 紅 | 比較頁 C；原則 4（安靜） | confirmed |
| asset-container / on-asset-container | #FFE4C1（primary 92）/ #261900（14.02:1） | 記帳的資產段落：夾子的底色，另標「＋」；裡面的組與金額仍是純白面。只出現在記帳，不和 primary-container（已收藏）同畫面 | `decisions/2026-12-18-month-close-steps.html` | confirmed |
| liability-container / on-liability-container | #CBE6FF（liability 90）/ #001E2F（13.29:1） | 記帳的負債段落：夾子的底色，另標「－」；和 asset-container 在三種色覺模擬下都分得開（CIEDE2000 25.4–31） | 同上 | confirmed |

地圖上的點沿用上面的角色，不新增顏色：沒看過用 new、看過用 surface 加 on-surface-variant 框、收藏用 primary-container 加心；大小和圖形也不同，不只靠顏色（unconfirmed）。底圖調淡到 0.6，讓點和小卡先被看到（原則 2）。

### Typescale（字）

| Item | Answer | Source or reason | Confirmation |
| --- | --- | --- | --- |
| Brand role face | jf open 粉圓（jf-openhuninn 2.1），中英數同一字型 | iPhone 沒有內建繁體圓體；圓體帶出軟萌放鬆感，只用在開頭句、空狀態句與頁標題 | confirmed |
| Plain role face | 黑體：iPhone/Mac 為 PingFang TC，英數用系統字（SF Pro） | 列的資料要像表格一樣對齊好比；系統字零成本 | confirmed (macOS) / unconfirmed (iOS) |
| Figure face | plain 的系統英數字；租金、坪數、距離一律 tabular-nums | 租金要上下對齊比較 | confirmed |
| Weights in use | 400 內文；600 租金與組標題；粉圓只有 400 | 兩種字重 | confirmed |
| Font stacks | brand: `"jf-openhuninn", "PingFang TC", "Microsoft JhengHei", sans-serif`；plain: `system-ui, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif` | `--md-sys-typescale-brand-font` / `--md-sys-typescale-plain-font` | confirmed |
| Delivery | 正式版：自架 `jf-openhuninn-2.1.ttf`（4,911,464 bytes）需依 `unicode-range` 切子集或只取用到的字，首屏只載入開頭句會用到的字；`font-display: swap` | 一個字重 4.9 MB 太大，不能整包載入 | unconfirmed |
| License | SIL Open Font License 1.1（Hanzi 部分源自 Kosugi Maru，Apache-2.0）；讀自 https://github.com/justfont/open-huninn-font LICENSE，2026-12-11；可用於網頁與 app，可內嵌 | | confirmed |

| Typescale role | Used for | Size / line height | Confirmation |
| --- | --- | --- | --- |
| headline-medium（brand） | 小報開頭句 | 28 / 36 | confirmed |
| title-medium（plain 600） | 列的租金、組標題 | 16 / 24 | confirmed |
| body-medium | 列的資料、備註 | 14 / 20（多行備註 14 / 24） | confirmed |
| label-large | 按鈕 | 14 / 20 | confirmed |
| label-medium | 日期章、標籤、次要說明 | 12 / 16 | confirmed |

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character | 開頭句 28px 粉圓，是內文 14px 的 2 倍；列裡的租金只用 16px 黑體 600、不用粉圓 | 可愛只在開頭一句；數字要像表格一樣好比（原則 2） | confirmed |

### Shape（形狀）

| Shape step | Used for | Confirmation |
| --- | --- | --- |
| corner-medium 12 | 地區組容器 | confirmed |
| corner-small 8 | 標籤、日期章、備註輸入框 | confirmed |
| corner-full | 按鈕 | confirmed |

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character | 微圓：大的容器 12、小件 8、按鈕全圓 | 親切、觸控為主，但不像玩具；數字區仍規整 | confirmed |

### Surface And Elevation（表面與層次）

| Level | Separation method | Surface role or elevation level | Confirmation |
| --- | --- | --- | --- |
| Page regions | 白底＋背景圓點；圓點固定在視窗，捲動時不跟著內容動 | surface + dot | confirmed |
| Sections | 地區組：白面＋1px outline-variant 框線，無陰影 | surface-container-lowest | confirmed |
| Items in a list | 組內列與列之間 1px 分隔線 | outline-variant | confirmed |
| Layers above the page | 復原小條、比較頁、詳細頁 | inverse-surface（小條）；elevation 2 | unconfirmed |
| Layers above the page（2026-12-30） | 選類別的抽屜（記帳「消費」）：白面貼著畫面下緣，上面兩角 medium，無陰影；後面一層 `--md-sys-color-scrim`（on-surface 的 40%）壓暗整頁，蓋過底部導覽與復原小條 | surface；scrim | unconfirmed |

### State Layers（狀態層）

| State | Opacity | Confirmation |
| --- | --- | --- |
| hover | 8 | confirmed |
| focus | 10 | confirmed |
| pressed | 10 | confirmed |
| dragged | 16 | unconfirmed |

### Motion（動效）

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character: tempo | `short3` / `medium2` / `medium4`（150 / 300 / 400ms）；離場一律較短（展開 300、收合 200） | 懶洋洋、平穩偏慢；一天看好幾次，不能拖 | confirmed |
| Character: easing | standard 系列；進場 standard-decelerate、離場 standard-accelerate；不回彈 | 放鬆，不跳 | confirmed |
| Character: travel | 原地：列往下長高同時淡入，下面的組跟著挪 | 內容不飛來飛去，數字位置穩定 | confirmed |
| Character: choreography | 一次一件事；不 stagger | 原則 4 安靜 | confirmed |
| Signature motion | none | 可愛靠細節與按下的回饋，不靠招牌動畫 | unconfirmed |
| Never animates | 開頭句、組標題的數量、租金、導覽列；沒有進場動畫 | 原則 2、4 | confirmed |

| Motion token | Value | Used for | Confirmation |
| --- | --- | --- | --- |
| `--md-sys-motion-duration-short3` | 150ms | 按下回饋、收藏心形填滿 | confirmed |
| `--md-sys-motion-duration-short4` | 200ms | 列收合、離場 | confirmed |
| `--md-sys-motion-duration-medium2` | 300ms | 列展開 | confirmed |
| `--md-sys-motion-duration-medium4` | 400ms | 整頁切換（進詳細頁、比較頁） | unconfirmed |
| `--md-sys-motion-easing-standard` | cubic-bezier(0.2, 0, 0, 1) | 狀態變化 | confirmed |
| `--md-sys-motion-easing-standard-decelerate` | cubic-bezier(0, 0, 0, 1) | 進場、展開 | confirmed |
| `--md-sys-motion-easing-standard-accelerate` | cubic-bezier(0.3, 0, 1, 1) | 離場、收合 | confirmed |

| Change | Job | What moves | Duration and easing token | With reduce-motion | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 按收藏 | feedback | 心形填滿、按鈕換成已收藏樣式 | `short3`, `standard` | 不變 | confirmed |
| 收藏後該列展開打星與備註 | continuity | 列往下長高並淡入，下面的組同步下移 | `medium2`, `standard-decelerate` | 直接展開 | confirmed |
| 列收合 | continuity | 反向收合 | `short4`, `standard-accelerate` | 直接收起 | confirmed |
| 按不要 | feedback | 列變淡並移到清單最後；底部出現復原小條 | `medium2`, `standard`；小條 `short4` 進場 | 直接變淡、小條直接出現 | unconfirmed |
| 復原小條消失 | continuity | 往下滑出 | `short3`, `standard-accelerate` | 直接消失 | unconfirmed |
| 進詳細頁／返回 | continuity | 前進向左滑入，返回向右 | `medium4` / `medium2`, decelerate / accelerate | 淡入淡出 `short4` | unconfirmed |
| 載入中 | waiting | 300ms 內不顯示；之後顯示與列相同形狀的骨架 | — | 不變 | unconfirmed |
| 新物件出現 | — | nothing：資料是開 app 時就有的，不做進場動畫 | — | — | confirmed |
| 記帳月結換步驟（資產 → 負債 → 看結果） | — | nothing：換步驟算導覽，直接換、回到頁首；步驟列與底部按鈕只有按下回饋 | 按下回饋 `short3`, `standard` | 不變 | unconfirmed |
| 貸款資料展開／收起 | continuity | 同列的展開與收合 | 同列展開（`medium2`／`short4`） | 直接展開 | unconfirmed |
| 貸款走勢圖換一筆 | — | nothing：圖和答案直接換；列只有按下回饋 | 按下回饋 `short3`, `standard` | 不變 | unconfirmed |
| 貸款「比上個月多」那一句出現／消失 | — | nothing：跟著存好的金額直接出現、直接消失，不搶金額的注意（原則 4） | — | 不變 | unconfirmed |
| 記帳點算式的「資產」「負債」 | — | nothing：算導覽，直接到那一夾；只有按下回饋 | 按下回饋 `short3`, `standard` | 不變 | unconfirmed |
| 地圖的小卡打開／收起 | continuity | 從下緣往上滑入並淡入，收起反向；換另一個點時內容直接換 | `short4`, `standard-decelerate`／`short3`, `standard-accelerate` | 直接出現、直接消失 | unconfirmed |
| 地圖的點被按下或選到 | feedback | 點放大並加一圈 primary | `short3`, `standard` | 直接放大 | unconfirmed |
| 地圖移動（點會被小卡蓋住時、看整個圈、雙指縮放） | continuity | 地圖本身平移或縮放（Leaflet 內建） | Leaflet 預設 250ms，不是 token | 直接到位 | unconfirmed |
| 記帳「消費」換月份、資料更新 | — | nothing：換月份算導覽，直接換；新的刷卡是打開時就有的，不做進場動畫；「‹ 2026/11」只有按下回饋 | 按下回饋 `short3`, `standard` | 不變 | unconfirmed |
| 記帳「消費」點開一類、「銀行沒寫店名」 | continuity | 同列的展開與收合；箭頭直接換方向 | 同列展開（`medium2`／`short4`） | 直接展開 | unconfirmed |
| 記帳「消費」選類別的抽屜打開／收起 | continuity | 抽屜從畫面下緣滑上來，後面同時壓暗；收起反向，選了類別就收 | `medium2`, `standard-decelerate`／`short4`, `standard-accelerate` | 直接出現、直接消失 | unconfirmed |
| 記帳「消費」改了一家店的類別 | continuity | 兩類的橫條變長、變短；金額和占比直接換（數字不動畫），類別不換位置 | `medium2`, `standard` | 橫條直接到位 | unconfirmed |
| 設定頁開關切換 | feedback | 圓點滑到另一側並由小變大（M3 switch），軌道換色；按下時開關周圍一層狀態層 | `short3`, `standard` | 直接切換 | unconfirmed |

## Not Doing（不做）

- 不用拉拉熊或任何吉祥物、角色圖；可愛靠圓點、圓體開頭句、微動效與手感。
- 不做未讀紅點、徽章數字或「你還有 N 間沒看」的提醒（原則 4）。
- 不把圓點、插圖或漸層鋪到數字底下；不做卡片陰影＋框線＋大圓角的疊加。
