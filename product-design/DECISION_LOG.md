# Decision Log（決策紀錄）

Document Language: zh-Hant (繁體中文)

Designer: none

## Team（團隊）

| Who | Role | Decides | Since | Until |
| --- | --- | --- | --- | --- |
| Steven (zzrilakkuma) | 都自己來 | product, design, engineering | 2026-12-11 | |

## Entries（紀錄）

| Date | Mode | Change | Reason | Confirmed by |
| --- | --- | --- | --- | --- |
| 2026-12-11 | discover | 研究摘要寫入 `PRODUCT_BRIEF.md` › Research Summary | PM 確認研究摘要：照 591 卡片順序、可愛靠微動效、已下架要標示、卡片標籤精簡 | PM in the conversation |
| 2026-12-11 | discover | 只做淺色、不做深色模式；比較頁字型用 jf open 粉圓 v2.1（`product-design/fonts/`，SIL OFL 1.1，4.9 MB） | 白底黃圓點是 app 的個性，深色之後再說；iPhone 沒有內建繁體圓體，需載入字型才看得到真實效果 | PM in the conversation |
| 2026-12-11 | discover | 寫入 `DESIGN_DIRECTION.md` 全文，選自 `direction-comparison.html` 方向 C「今天的小報」（未混）；設計原則五條確認；比較頁標記已選 | PM 在比較頁選 C，原則回答「都可以」，沒有其他參考 | PM via comparison page |
| 2026-12-11 | discover | 寫入 `EXPERIENCE_MAP.md` 的導覽、核心任務路徑、功能清單與畫面狀態；列加照片小方圖（`PRODUCT_BRIEF.md` › Search Criteria、`DESIGN_DIRECTION.md` › Content）；產生 `color-system.html`；建 `CLAUDE.md` 指向設計文件 | PM 確認畫面規劃、深度門檻與列上放縮圖，選擇建 CLAUDE.md | PM in the conversation |
| 2026-12-11 | feature-change | 新增「之前」切換（secondary，小報頂端，1 步，不影響核心任務）：`EXPERIENCE_MAP.md` › Feature Registry、Screens And States | PM 決定小報只放今天的，前幾天沒處理的收進「之前」 | PM in the conversation |
| 2026-12-11 | feature-change | 記帳開始設計，只做每月快照：`PRODUCT_BRIEF.md` › Product Summary、Non-Goals、Related Documents；`EXPERIENCE_MAP.md` › Navigation Model、Feature Registry、Screens And States；行為寫在 `docs/superpowers/specs/2026-12-11-steven-app-bookkeeping-design.md` | PM 不再用 Notion 記帳，要把每月快照的記法做進 app；原本登記為「之後再做」 | PM in the conversation（開始做、只做每月快照、做成底部導覽項）；unconfirmed（tier、切換、畫面狀態） |
| 2026-12-11 | feature-change | 記帳的四項決定：月結為 secondary（`EXPERIENCE_MAP.md` › Feature Registry）；記帳頂端只放數字、不用粉圓開頭句（`EXPERIENCE_MAP.md` › Screens And States › 記帳：這個月）；月份用記的當下那個月、信用卡應繳不算負債（記帳規格第 6、13 節） | PM 看過規格草稿後回答 | PM in the conversation |
| 2026-12-15 | build | 找房小報的錯誤狀態改成「上次抓 591 失敗，下個整點會再試」（on-surface-variant，不用 error 紅），拿掉「＋重試」：`EXPERIENCE_MAP.md` › Screens And States › 找房小報 | app 端重試要帶 GitHub token 去觸發抓取，為一個按鈕不划算；每小時本來就會再抓（計畫 2 Task 6 brief） | controller ruling (plan 2 Task 6)；unconfirmed by PM |
| 2026-12-15 | build | 找房小報、之前、收藏做好（今天／之前／收藏切換、收藏與不要附復原、列上打星與備註）：`EXPERIENCE_MAP.md` › Feature Registry、Core Tasks、Screens And States | 計畫 2 Task 6 實作；比較頁留給 Task 7 | plan 2 Task 6 |
| 2026-12-15 | build | 物件詳細頁與比較頁做好，收藏分頁加勾選：`EXPERIENCE_MAP.md` › Core Tasks（2、3 的 Result）、Feature Registry、Screens And States › 物件詳細頁、比較。agent 自己決定的項目：比較頁欄頭放照片＋兩行標題（連到詳細頁）；比較列只在勾 2–3 間時出現，進場 `short4` decelerate、離場 `short3` accelerate（同復原小條）；勾滿 3 間後其餘勾選框變淡停用，沒有提示文字；詳細頁與比較頁不做換頁動畫（`DESIGN_DIRECTION.md` › Motion 的「進詳細頁／返回」仍是 unconfirmed 草稿）；比較頁「可開伙」未標示寫「沒標示」、電梯寫「不明」；詳細頁電梯只在頂樓加蓋顯示；收藏／不要的 server action 改為 revalidate `/hunt` 整個 layout，詳細頁與比較頁才會看到新的 mark | 計畫 2 Task 7 實作；上述項目文件沒寫到，先照原則 4（安靜）與 5（照 591）決定 | plan 2 Task 7；unconfirmed by PM |
| 2026-12-15 | build | 詳細頁與比較頁複查後調整：勾選存在網址 `?pick=`（返回與重新整理保留，無效的靜靜丟掉）、比較列與復原小條同時出現時上下疊放、比較頁欄頭加「已下架」、「元/月」放得下就與數字同行：`EXPERIENCE_MAP.md` › Screens And States › 物件詳細頁、比較 | 復原小條會蓋住比較列 5 秒；從比較頁返回勾選會消失；比較時看不出已下架（plan 2 Task 7 review） | plan 2 Task 7 review；unconfirmed by PM |
| 2026-12-15 | build | 設定與首次開啟引導（開始用）做好，登入標為已做：`EXPERIENCE_MAP.md` › Feature Registry、Screens And States › 設定、首次開啟引導；開關動效寫在 `DESIGN_DIRECTION.md` › Motion。agent 自己決定的項目：說明句與按鈕放在白面板上、次要按鈕「先不用，直接看」用白底框線、引導每個狀態都能離開、開關存的時候不變淡、App 圖示的圓點照背景斜向格子排 | 計畫 2 Task 8 實作；說明句壓在圓點上不好讀，照原則 2（可愛在旁邊，數字在中間） | plan 2 Task 8；unconfirmed by PM |
| 2026-12-15 | build | 找房上線：部署到 Vercel（`https://steven-app-mu.vercel.app`，區域 sin1），iPhone 加入主畫面、登入、開通知、測試推播都驗收通過；成功指標從這天開始觀察：`PRODUCT_BRIEF.md` › Success Measures | 計畫 2 Task 9；Steven 在 iPhone 上驗收後回覆「驗收通過了」，測試推播送達（Apple push 回 201） | PM in the conversation |
| 2026-12-15 | feature-change | 登入改用 passkey 解鎖，新增「設定 passkey」畫面（occasional，登入畫面下方連結，1 步，不影響核心任務與導覽）：`EXPERIENCE_MAP.md` › Feature Registry、Screens And States › 登入、設定 passkey | PM 要把登入的密碼改成 passkey；密碼只留著把關第一次設定 | PM in the conversation（改用 passkey）；unconfirmed（設定方式、文案、狀態） |
| 2026-12-15 | feature-change | 設定頁最下面加「登出」（occasional，2 步，不影響核心任務）：`EXPERIENCE_MAP.md` › Feature Registry › 登出、Screens And States › 設定 | PM 已經登入，沒辦法登出來測 passkey 解鎖 | PM in the conversation（要能登出）；unconfirmed（位置、不跳確認） |
| 2026-12-15 | build | 背景圓點改成固定在視窗、捲動時不動（`app/globals.css` 的 `body::before` 固定層，不用 iOS 上不可靠的 `background-attachment: fixed`）：`DESIGN_DIRECTION.md` › Surface And Elevation › Page regions | PM 希望背景不要跟著滑動；圓點跟著捲沒有作用，位置、顏色、間距不變 | PM in the conversation |
| 2026-12-15 | fix | 「今天」改看符合時間與推播送出時間中較晚的那個（原本只看符合時間）：`docs/superpowers/specs/2026-12-11-steven-app-rental-design.md` 第 192 行；`EXPERIENCE_MAP.md` › Feature Registry › 之前 的「一天從 08:00 算起」不變 | Steven 回報點開新物件推播後小報上看不到那間：保留到後來才推的物件被算進「之前」，夜間整合推播每天都會遇到 | PM in the conversation（回報問題）；unconfirmed（修法） |
| 2026-12-15 | build | 記帳「這個月」（`/ledger`）與底部導覽做好（找房、記帳兩項）：`EXPERIENCE_MAP.md` › Navigation Model、Feature Registry。agent 自己決定的項目：三個切換（這個月、走勢、固定支出）只剩一個，不放單段切換，等走勢做好再放；月份、結帳狀態與三行總額合成頂端一塊白面，不讓數字壓在圓點上；每組永遠列出（包含空的），每組底下有「加一個」；負債各組標題寫「負債・貸款」等；總額用「比上次 +12,340」，沒變寫「比上次 0」；沒有帳戶時不顯示三行總額；「結好了」放在頁尾、結好後隱藏；除了改金額、拿掉、結好了，「加一個」也附復原；「沒變」不附復原；只在最新的月份拿掉帳戶才封存；底部導覽高 64 加安全區，目前項用 primary；`EXPERIENCE_MAP.md` › Screens And States › 記帳：這個月的讀取失敗沒有專用畫面 | 記帳規格第 6、10 節；`DESIGN_DIRECTION.md` 原則 2（數字在純白面）、原則 3（先做再復原）、原則 4（安靜） | spec 2026-12-11；unconfirmed by PM |
| 2026-12-15 | build | 記帳「走勢」（`/ledger/trend`）、「固定支出」（`/ledger/monthly`）與頂端三段切換做好：`EXPERIENCE_MAP.md` › Navigation Model、Feature Registry、Screens And States。agent 自己決定的項目：過去的月份頂端切換標在「走勢」、左上返回固定連到走勢；折線圖用 primary 線、outline-variant 格線、系統字刻度，橫軸照實際月份、空檔不畫點、超過 24 個點只留最後一個點；「不付了」寫這個月為結束月，照規格寫這個月；因為結束月當月仍計入，所以這個月的總額不變、下個月起才進已結束，列上標「這個月是最後一次」並多一個「還是要付」；改過金額留下的舊金額不算已結束，只在新列小字寫「之前 99」；同組由大到小排；已結束的一組用既有的變淡 token，沒有動作；空狀態句放在白面上；撤銷「加一個」與改金額時會刪掉該動作自己新增的那一列；三個畫面共用 `app/ledger/layout.tsx` 的復原小條與底部導覽 | 記帳規格第 10 節；`DESIGN_DIRECTION.md` 原則 2（數字在純白面）、3（先做再復原）、4（安靜） | spec 2026-12-11；unconfirmed by PM |
| 2026-12-15 | build | 找房條件放寬：不再要求「租金補貼」標記；獨立套房可開伙的也收，列上格局的位置寫「獨立套房」，設定頁的找房條件跟著改：`PRODUCT_BRIEF.md` › Search Criteria（類型與格局、租補） | 照原條件 591 上只有 3 間符合，Steven 覺得太少 | PM in the conversation（兩項條件）；unconfirmed（列上「獨立套房」的寫法，照原則 5 用 591 的類型名稱） |
| 2026-12-16 | build | 找房條件整份重訂：改以車站 800 公尺內為準，租金含管理費，沒電梯只收 3 樓以下，頂加、分租、已租出不收，套房 12 坪以上且不必可開伙，列上加「對外窗要問」：`PRODUCT_BRIEF.md` › Search Criteria | Steven 在南港、女友在汐止上班；舊條件放進分租、變相頂加和機場旁的物件，卻擋掉車站旁的電梯房 | PM in the conversation；unconfirmed（「對外窗要問」的寫法、每坪 400 元門檻） |
| 2026-12-17 | build | 找房位置加入內湖靠南港的一帶（東湖、葫洲捷運站 800 公尺內），小報多一組「內湖」，排在汐止後面、信義前面：`PRODUCT_BRIEF.md` › Search Criteria、`DESIGN_DIRECTION.md` › Design concept | PM 原話「把內湖靠近南港的區域也找進來」；文湖線到南港展覽館只有兩三站 | PM in the conversation；unconfirmed（以東湖、葫洲為界、組的順序） |
| 2026-12-18 | build | 記帳月結改成分三步（資產 → 負債 → 看結果），資產與負債各用一種顏色的段落：`EXPERIENCE_MAP.md` › Feature Registry › 記帳：月結、Screens And States › 記帳：這個月、某個月的快照；`DESIGN_DIRECTION.md` › Key Colors、Extension Roles（asset-container、liability-container）、Motion；選自 `decisions/2026-12-18-month-close-steps.html` 的 A | Steven 要用步驟的方式結算，並且一眼分得出資產和負債；現有的蜂蜜黃底代表已收藏、紅色只給錯誤，所以新增兩組顏色 | PM in the conversation（選 A、新增兩組顏色）；unconfirmed（文案、空狀態、載入、換步驟不做動效） |
| 2026-12-18 | build | 找房條件改成只看南港車站一帶（直線 1.5 公里內），租金含管理費上限 22,000，沒電梯收到 4 樓，1房2廳也收，591 沒給座標的南港區刊登照推並標「位置要查」，列上改寫離南港車站的距離：`PRODUCT_BRIEF.md` › Search Criteria | 兩天只有 13 間新刊登、沒有一間過關；18,000 以內整個南港區只有 3 間。PM 原話「把地點範圍限縮南港車站一帶，其他條件嘗試放寬」，不收南港整區（太遠） | PM in the conversation；unconfirmed（1.5 公里、「位置要查」的寫法、小報仍分五組） |
| 2026-12-18 | feature-change | 負債的列加「到銀行查」連結與原貸金額，兩者記在帳戶上、展開後可改：`EXPERIENCE_MAP.md` › Feature Registry › 記帳：月結、Screens And States › 記帳：這個月；資料欄位見記帳規格第 8 節 | Steven 月結時要能直接點去銀行查餘額，並看到每筆信貸一開始借多少；國泰的網址取自他在 Notion 記的那筆，台新沒有記 | PM in the conversation（連結、原貸金額）；unconfirmed（「到銀行查」的寫法、國泰網址套用到所有國泰信貸） |
| 2026-12-18 | build | 顯示每個月是哪一天結的帳（頂端「12/18 結好了」、走勢清單每月一行「10/15 結」），台新信貸的查詢網址用台新官網的個人網銀入口：`EXPERIENCE_MAP.md` › Screens And States › 記帳：這個月、記帳：走勢 | Steven：月初結和月底結差在信用卡扣了沒、信貸還了沒，金額不能直接比；日期用原本就存的 `closed_at`，匯入的舊月份存的是匯入那天，不是真正結帳日 | PM in the conversation（要記結帳日、台新放網銀網址）；unconfirmed（寫法、位置） |
| 2026-12-18 | feature-change | 找房小報拿掉地區分組，改成一份清單（新的在前），清單上方加排序：最新、租金低、坪數大、離車站近；列上不再寫行政區：`DESIGN_DIRECTION.md` › Concept And Signature（識別點「地區組標題與數量」拿掉）、`EXPERIENCE_MAP.md` › Feature Registry（排序） | PM 原話「把那個分類拿掉…我只要看通通符合我條件的就好…以先後順序幫我列下來，然後可以讓我做一個條件的排列」；現在只看南港車站一帶，地區組幾乎都是 0 | PM in the conversation；unconfirmed（排序的四個選項與寫法、今天與之前是否合併） |
| 2026-12-18 | feature-change | 找房小報的「今天」與「之前」合成一張清單，頂端只剩「全部／收藏」；每列加標籤寫哪一天找到的（「12/18 找到」），照日期新的在前：`EXPERIENCE_MAP.md` › Feature Registry › 之前（removed）、Screens And States | PM 原話「不用分成兩張了，就合成一張清單…用日期的標籤來分，看是哪一天找到的」 | PM in the conversation；unconfirmed（分頁叫「全部」、標籤寫「M/D 找到」、收藏的留在全部直到下架） |
| 2026-12-18 | build | 找房位置從離南港車站 1.5 公里放寬到 2 公里：`PRODUCT_BRIEF.md` › Search Criteria › 位置 | 1.5 公里圈內 22,000 以下只有 4 間、符合的 2 間；放到 2 公里多 4 間左右。PM：「好試試看」 | PM in the conversation |
| 2026-12-21 | build | 負債列加還款進度：貸款與分期的列下面一行「已還 36%・剩 51 期・2031/02 還清」，有原貸金額時加一條負債冷色的已還細條，沒填的部分寫「待填」；展開後多「總共幾期」「第一期是哪個月」兩欄，跟原貸金額、查詢網址一起存、附復原（migration 0011）：`EXPERIENCE_MAP.md` › Feature Registry › 記帳：月結、Screens And States › 記帳：這個月；記帳規格第 6 節 | owner 要在月結時看到每筆信貸還了多少、還剩幾期、哪個月還清（coordinator 轉達）；剩幾期與還清月份只用期數和第一期算，不從每月還款額或利率推，照「沒填就寫待填，不要猜」；進度條用負債段落既有的兩個顏色，不新增顏色（原則 2：數字在純白面上清楚可讀） | owner via coordinator；unconfirmed（文案、「剩幾期」含這個月、只算到月份不算到日、借款與其他類別填了才顯示、進度條） |

## Open Questions（待確認）

| Opened | Question | Document and entry | Owner |
| --- | --- | --- | --- |
| 2026-12-11 | 比較頁沒展示的部分先照草稿：寬螢幕 480px 置中、surface-container 用途、error 用途、浮層表面、拖曳狀態、無招牌動效、不要／復原小條／進詳細頁／載入的動效；iOS 上的系統字；粉圓正式版的切子集載入 | DESIGN_DIRECTION.md › Density Profile、System Color Roles、Surface And Elevation、State Layers、Motion、Typescale（9 項） | PM |
| 2026-12-11 | 各畫面的空、載入、錯誤狀態先照草稿 | EXPERIENCE_MAP.md › Screens And States（7 個畫面） | PM |
| 2026-12-11 | 記帳先照草稿：頂端「這個月／走勢／固定支出」切換；走勢與固定支出的 tier；四個畫面的空、載入、錯誤狀態 | EXPERIENCE_MAP.md › Feature Registry（記帳：走勢、固定支出）、Screens And States（記帳 4 個畫面） | PM |
| 2026-12-15 | 找房小報做出來時 agent 自己決定的 7 項還沒確認：切換列放最上面與設定同一列、日期章只在「今天」、抓取失敗那行三個分頁都顯示、「仲介」標籤在第二行已寫時不重複、收藏／不要沒存到時用底部小條說「沒存到，再試一次」、復原小條在存好之後才出現、按不要時列只變淡而沉到組底不做位移動畫；另外，之前分頁的組標題仍顯示今天的 N 間新的 | `EXPERIENCE_MAP.md` › Screens And States › 找房小報；`DESIGN_DIRECTION.md` › Motion › 按不要 | PM |
| 2026-12-15 | 詳細頁與比較頁做出來時 agent 自己決定的 5 項還沒確認：比較欄頭放照片＋標題、比較列進出場動效、勾滿 3 間後其餘停用且無提示、詳細頁與比較頁不做換頁動畫、「沒標示」「不明」的寫法 | `EXPERIENCE_MAP.md` › Screens And States › 物件詳細頁、比較；`DESIGN_DIRECTION.md` › Motion | PM |
| 2026-12-15 | 設定與開始用做出來時 agent 自己決定的 5 項還沒確認（見同日 build 紀錄）；另外 App 圖示（白底圓點＋primary 圓裡的白色小屋）要在 iPhone 主畫面上看過 | `EXPERIENCE_MAP.md` › Screens And States › 設定、首次開啟引導；`DESIGN_DIRECTION.md` › Motion › 設定頁開關切換 | PM |
| 2026-12-15 | 登入改 passkey 時 agent 自己決定的 4 項還沒確認：第一把 passkey 用原本的密碼把關（不是一次性設定碼）、建好後直接登入、登入頁不自動跳出 passkey 視窗要按按鈕、兩頁的文案與錯誤說法 | `EXPERIENCE_MAP.md` › Feature Registry › 設定 passkey；Screens And States › 登入、設定 passkey | PM |
| 2026-12-15 | 走勢與固定支出做出來時 agent 自己決定的項目還沒確認（見同日 build 紀錄）：過去月份的切換標在走勢、「不付了」這個月仍計入、舊金額只留小字「之前」、已結束的一組變淡到 0.45（對比偏低） | `EXPERIENCE_MAP.md` › Screens And States › 記帳：走勢、某個月的快照、固定支出 | PM |
| 2026-12-15 | 獨立套房在列上沒有格局，先在格局的位置寫 591 的類型名稱「獨立套房」，沒有另外做標籤 | `lib/hunt/view.ts` › toRowView；`PRODUCT_BRIEF.md` › Search Criteria › 類型與格局 | PM |
| 2026-12-16 | 這間是 Steven 自己住還是兩個人住？一起住的話套房門檻建議 15 坪、優先 2 房；另外「對外窗要問」的寫法與每坪 400 元的分租門檻是 agent 定的 | `PRODUCT_BRIEF.md` › Search Criteria › 坪數、分租與已租出、對外窗 | PM |
| 2026-12-18 | 負債列的「到銀行查」寫法與位置、欄位名稱「原貸金額」「查詢網址」、國泰的網址套用到所有名稱以「國泰信貸」開頭的帳戶，還沒確認；結帳日的寫法（「12/18 結好了」「10/15 結」）與匯入的舊月份要不要補真正的結帳日也還沒決定；另外，月結分步驟做出來時 agent 自己決定的項目也還沒確認：步驟列與段落上的文案、第 3 步的說明句、空狀態、載入骨架、換步驟不做動效、過去還沒結的月份也分三步 | `EXPERIENCE_MAP.md` › Screens And States › 記帳：這個月、某個月的快照；`DESIGN_DIRECTION.md` › Motion › 記帳月結換步驟 | PM |
| 2026-12-18 | 月結分步驟做出來時 agent 自己決定的項目還沒確認：步驟列與段落上的文案、第 3 步的說明句、空狀態、載入骨架、換步驟不做動效、過去還沒結的月份也分三步 | `EXPERIENCE_MAP.md` › Screens And States › 記帳：這個月、某個月的快照；`DESIGN_DIRECTION.md` › Motion › 記帳月結換步驟 | PM |
| 2026-12-18 | 排序的四個選項（最新、租金低、坪數大、離車站近）夠不夠？分頁叫「全部」、日期標籤寫「M/D 找到」可以嗎？ | `EXPERIENCE_MAP.md` › Feature Registry › 排序 | PM |
| 2026-12-21 | 還款進度的寫法（「已還 36%・剩 51 期・2031/02 還清」「剩幾期待填」）、「剩幾期」把這個月那期算進去、還清只寫到月份、借款與其他負債要填了期數或原貸才顯示、兩個新欄位叫「總共幾期」「第一期是哪個月」，還沒確認；每筆信貸的期數與第一期月份要 owner 在 app 裡填 | `EXPERIENCE_MAP.md` › Screens And States › 記帳：這個月 | PM |

## Resolved Questions（已解決）

| Opened | Resolved | Question | Answer | Confirmed by |
| --- | --- | --- | --- | --- |
| 2026-12-11 | 2026-12-11 | 深度門檻沿用預設？ | 可以：核心 2 步、次要 3 步 | PM in the conversation |
| 2026-12-11 | 2026-12-11 | 方向 C 的列要不要放照片？ | 列左邊放第一張照片小方圖 | PM in the conversation |
| 2026-12-11 | 2026-12-11 | 月結算核心還是次要？ | 先算次要功能 | PM in the conversation |
| 2026-12-11 | 2026-12-11 | 記帳頂端要不要用粉圓開頭句？ | 不用，先放數字就好；`DESIGN_DIRECTION.md` › Signature Elements 不變 | PM in the conversation |
| 2026-12-18 | 2026-12-18 | 小報不分地區之後，「今天」與「之前」要不要合成一份清單？ | 要，合成一張，用日期標籤看是哪一天找到的 | PM in the conversation |
