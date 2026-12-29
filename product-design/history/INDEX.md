# Screen History（畫面歷史）

<!--
Written by uiux-director's scripts/screen-history.mjs: one row per screenshot kept after a screen changed. Rows are appended and never rewritten.
- Screen, State, and Feature are named as EXPERIENCE_MAP.md names them; `default` is the state a screen opens in.
- Change says what a viewer sees on this screenshot that differs from the one before it. Why it changed is in DECISION_LOG.md, in the entry of the same date and mode that names this screen.
- Mode `baseline` is a screen as it was before its first recorded change; `rebuilt` is a screenshot made later from an old commit.
- Commit is the project's commit when the screenshot was taken; a `+` after it means the change itself was not committed yet.
- File is relative to this folder. This file is not read before UI work (uiux-director/references/screen-history.md › Reading The History).
-->

## Snapshots（畫面紀錄）

| Date（日期） | Screen（畫面） | State（狀態） | Feature（功能） | Mode（模式） | Change（看得出來的改變） | Size（尺寸） | Commit | File（檔案） |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-18 | 記帳：這個月 | default | 記帳：月結 | baseline | 改動前的樣子：三行總額在上，所有組一頁到底 | 390×844 | d87d954+ | ledger-month/2026-12-18-1.png |
| 2026-12-18 | 記帳：這個月 | default | 記帳：月結 | build | 月份下面多了三格步驟列，這一步只看資產，放在暖色的一夾裡，底部固定「下一步：負債」 | 390×844 | d87d954+ | ledger-month/2026-12-18-2.png |
| 2026-12-18 | 記帳：這個月 | 結好了 | 記帳：月結 | baseline | 改動前的樣子：結好了之後與還沒結同一個排法 | 390×844 | d87d954+ | ledger-month/2026-12-18-3.png |
| 2026-12-18 | 記帳：這個月 | 結好了 | 記帳：月結 | build | 頂端三行變成資產 − 負債 = 淨值的算式，下面資產與負債各一夾 | 390×844 | d87d954+ | ledger-month/2026-12-18-4.png |
| 2026-12-18 | 記帳：這個月 | 第 2 步：負債 | 記帳：月結 | baseline | 改動前的樣子：貸款列只有名稱與金額 | 390×844 | 19921ce+ | ledger-month/2026-12-18-5.png |
| 2026-12-18 | 記帳：這個月 | 第 2 步：負債 | 記帳：月結 | feature-change | 貸款列下面多了「到銀行查」連結，小字多了「原貸 500,000」 | 390×844 | 19921ce+ | ledger-month/2026-12-18-6.png |
| 2026-12-18 | 記帳：走勢 | 有資料 | 記帳：走勢 | build | 月份清單每個月下面多一行結帳那天 | 390×844 | da413f6+ | screen-2/2026-12-18-1.png |
| 2026-12-21 | 記帳：這個月 | 第 2 步：負債 | 記帳：月結 | build | 貸款與分期的列下面多了一行「已還 36%・剩 51 期・2031/02 還清」和一條冷色的已還細條，沒填的部分寫「待填」 | 390×844 | 325305e | ledger-month/2026-12-21-1.png |
| 2026-12-22 | 記帳：這個月 | 結好了 | 記帳：月結 | feature-change | 還有「待填」的貸款與分期列右邊多了「填寫」按鈕 | 390×844 | c3ce5e2+ | ledger-month/2026-12-22-1.png |
| 2026-12-22 | 記帳：這個月 | 結好了 | 記帳：月結 | build | 「填寫」按鈕換成每筆貸款下面固定的三格，沒填的格子寫欄位名稱和「待填」 | 390×844 | 6c64ef1+ | ledger-month/2026-12-22-2.png |
| 2026-12-22 | 記帳：這個月 | 貸款資料展開 | 記帳：月結 | build | 貸款資料有自己的面板，只有原貸金額、總共幾期、第一期和查詢網址，底下有「好了」 | 390×844 | 6c64ef1+ | ledger-month/2026-12-22-3.png |
| 2026-12-22 | 記帳：這個月 | 結好了 | 記帳：貸款還完的走勢圖 | feature-change | 算式下面多了貸款走勢圖，寫著大概哪個月還完，實線是結帳記錄、虛線是估計 | 390×844 | b84e066+ | ledger-month/2026-12-22-4.png |
| 2026-12-22 | 記帳：這個月 | 第 2 步：負債 | 記帳：月結 | feature-change | 貸款列的三格和「待填」不見了，步驟列下面多一行貸款大概哪個月還完 | 390×844 | b84e066+ | ledger-month/2026-12-22-5.png |
| 2026-12-22 | 記帳：走勢 | 有資料 | 記帳：貸款還完的走勢圖 | feature-change | 淨值圖下面多了貸款走勢圖 | 390×844 | b84e066+ | screen-2/2026-12-22-1.png |
| 2026-12-22 | 記帳：走勢 | 只有一個月 | 記帳：貸款還完的走勢圖 | feature-change | 貸款只結過一個月：寫「資料還不夠」和再結幾個月就能估，圖上只有一個點 | 390×844 | cbcbfb8 | screen-2/2026-12-22-2.png |
| 2026-12-22 | 記帳：走勢 | 貸款都還清了 | 記帳：貸款還完的走勢圖 | feature-change | 貸款都還清了：寫還完的月份，實線一路到 0，沒有虛線 | 390×844 | cbcbfb8 | screen-2/2026-12-22-3.png |
| 2026-12-25 | 找房小報 | default | 找房小報 | baseline | 改動前的樣子：開頭句寫「今天有 4 間新的」，下面每列寫 12/24 找到 | 390×844 | 7774ba2 | hunt/2026-12-25-1.png |
| 2026-12-25 | 找房小報 | default | 找房小報 | feature-change | 開頭句變成「有 4 間新的，慢慢看」，不再寫「今天」 | 390×844 | 7774ba2 | hunt/2026-12-25-2.png |
| 2026-12-25 | 找房小報 | 去年找到的 | 找房小報 | feature-change | 去年找到的那列，日期標籤多了年份「2025/12/22 找到」 | 390×844 | 7774ba2 | hunt/2026-12-25-3.png |
| 2026-12-25 | 物件地圖 | default | 物件地圖 | feature-change | 新畫面：南港車站周圍一個圈，每間物件是一個點，分沒看過、看過、收藏 | 390×844 | d25108d+ | hunt-map/2026-12-25-1.png |
| 2026-12-25 | 物件地圖 | 點開小卡 | 物件地圖 | feature-change | 點一個點，下面出現小卡：照片、租金、坪數、格局、收藏、不要、到 591 看 | 390×844 | d25108d+ | hunt-map/2026-12-25-2.png |
| 2026-12-25 | 物件地圖 | 沒有物件 | 物件地圖 | feature-change | 圈照樣畫，下面寫圈裡現在沒有物件 | 390×844 | d25108d+ | hunt-map/2026-12-25-3.png |
| 2026-12-28 | 記帳：這個月 | 第 2 步：負債 | 記帳：月結 | feature-change | 乙信貸填得比上個月多，列名下面多一句「比上個月多 421,000，確定嗎？」 | 390×844 | ad1691f | ledger-month/2026-12-28-1.png |
| 2026-12-28 | 記帳：這個月 | 結好了，固定支出花在哪 | 記帳：固定支出花在哪 | feature-change | 新增固定支出的分類圖：各類金額、占比，有變的標出上次的金額 | 1170×2532 | 08d3dc8+ | ledger-month/2026-12-28-2.png |
| 2026-12-28 | 記帳：這個月 | 只有一個月，固定支出花在哪 | 記帳：固定支出花在哪 | feature-change | 只有一個月時只有占比，寫再記一個月就能比 | 1170×2532 | 08d3dc8+ | ledger-month/2026-12-28-3.png |
| 2026-12-28 | 記帳：這個月 | 沒有固定支出 | 記帳：固定支出花在哪 | feature-change | 沒有固定支出時只寫一句話 | 1170×2532 | 08d3dc8+ | ledger-month/2026-12-28-4.png |
| 2026-12-30 | 記帳：這個月 | 結好了，固定支出花在哪 | 記帳：固定支出花在哪 | feature-change | 每一類右邊多了向下的箭頭，可以點開；最後一行改寫刷卡的紀錄在「消費」 | 1170×2532 | 174d869+ | ledger-month/2026-12-30-1.png |
| 2026-12-30 | 記帳：這個月 | 固定支出花在哪，點開一類 | 記帳：固定支出花在哪 | feature-change | 點開訂閱，列出每一筆的名稱和金額，新的和停掉的寫在名稱下面 | 1170×2532 | 174d869+ | ledger-month/2026-12-30-2.png |
| 2026-12-30 | 記帳：這個月 | 結好了，固定支出花在哪 | 記帳：固定支出花在哪 | feature-change | 每一類右邊的箭頭拿掉，不能點開；圖和最後一行照舊 | 1170×2532 | f7b15be+ | ledger-month/2026-12-30-3.png |
| 2026-12-30 | 記帳：消費 | 花在哪，點開一類 | 記帳：消費的店家分類 | feature-change | 「花在哪」每一類右邊多了箭頭；點開超市∕量販，列出三家店的合計和筆數、「其他 3 家」和「銀行沒寫店名」，每家店右邊一個「改」 | 1170×1992 | 66023e4+ | ledger-charges/2026-12-30-1.png |
| 2026-12-30 | 記帳：消費 | 花在哪，改一家店的類別 | 記帳：消費的店家分類 | feature-change | 點「改」之後類別從下緣滑上來，後面壓暗；最上面是現在的類別，接著是取一個新類別的欄位和其他類別 | 1170×1992 | 66023e4+ | ledger-charges/2026-12-30-2.png |
| 2026-12-30 | 記帳：消費 | 花在哪，改好了 | 記帳：消費的店家分類 | feature-change | 虛構生鮮超市改到百貨：兩類的金額和橫條變了、位置沒變，底部小條寫改到哪一類並可以復原 | 1170×1992 | 66023e4+ | ledger-charges/2026-12-30-3.png |
