> 這份清單是為早期的模板寫的，圖片裡也是那些模板。

# iPhone 實機測試（圖文版）

測試網址：<填入>

用真的 iPhone 做兩輪：**Safari**（約 10 分鐘）和 **Threads 內建瀏覽器**。每一步都打勾或記下問題。

圖是自動測試拍的：照片是色塊加數字，文字是例子，你的畫面會是自己的照片。圖不是在真機拍的，按鈕位置和字型可能略有不同。

## 事前準備

- iPhone，iOS 16.4 以上。
- 相簿裡至少 30 張照片，**其中要有 HEIC**。沒有的話：設定 → 相機 → 格式 → 選「高效率」，再拍幾張。
- 記下 iPhone 型號和 iOS 版本（設定 → 一般 → 關於本機）。

## 第一輪：Safari

### S1. 打開網站

- **操作：** 用 Safari 打開上面的測試網址。
- **要看：** 首頁正常顯示，下方「從相簿選照片」按得動。沒有出現「這個瀏覽器無法製作影片」。

<img src="iphone-test/01-home.png" width="300" alt="01-home">

### S2. 選 30 張照片

- **操作：** 按「從相簿選照片」→ 選照片圖庫 → 勾 30 張（要包含 HEIC）→ 加入。依你記得住的順序點選。
- **要看：** 系統的照片選擇畫面能打開、能選到 30 張。

沒法自動截圖：這是 iOS 系統的相簿選取畫面。

### S3. 等照片準備好

- **操作：** 不用按任何東西。
- **要看：** 數字一路跑到 30 / 30，網頁沒有閃退或自己重新整理。沒有出現「有 N 張無法讀取」（有的話記下是哪種照片）。完成後自動進編輯畫面。

<img src="iphone-test/02-preparing.png" width="300" alt="02-preparing">

### S4. 看預覽

- **操作：** 看幾秒預覽；點畫面暫停、再點播放；拖下面的進度條。
- **要看：** 照片方向正確（沒有躺著或倒著）、預覽順暢、右下角看得到 `wrappeds.com`。

<img src="iphone-test/04-editor-flash.png" width="300" alt="04-editor-flash">

### S5. 換模板：拍立得

- **操作：** 按下面的「拍立得」。
- **要看：** 畫面換成拍立得疊照片的樣式。

<img src="iphone-test/04-editor-polaroid.png" width="300" alt="04-editor-polaroid">

### S6. 換模板：底片

- **操作：** 按「底片」。
- **要看：** 底片往下捲，有橘色日期。

<img src="iphone-test/04-editor-film.png" width="300" alt="04-editor-film">

### S7. 換模板：九宮格

- **操作：** 按「九宮格」。
- **要看：** 一格一格填滿，最後拉遠成一片。

<img src="iphone-test/04-editor-grid.png" width="300" alt="04-editor-grid">

### S8. 換模板：十二個月

- **操作：** 按「十二個月」。
- **要看：** 一個月一頁；左下秒數變長（30 張約 10–20 秒）。

<img src="iphone-test/04-editor-months.png" width="300" alt="04-editor-months">

### S9. 排序和刪除

- **操作：** 按右上的四個方塊圖示（照片）。長按一張拖到別的位置。按一張左上角的 ✕ 刪掉，下方出現「已刪除 · 復原」（約 6 秒），按「復原」看它回到原位。再刪一張，這次不復原，按「加照片」補回 30 張，最後先不要按「完成」。
- **要看：** 長按才會拿起照片，快速滑動仍可捲動清單；順序照你拖的改。滿 30 張時「加照片」格子會消失。

<img src="iphone-test/05-photo-sheet.png" width="300" alt="05-photo-sheet">

### S10. 寫一句話

- **操作：** 在照片清單點第 1 張，輸入一句中文（用你平常的輸入法）→ 右上「完成」→ 再按一次「完成」回預覽。
- **要看：** 打字中鍵盤沒有擋住文字，選字時不會漏字或重複。切到「拍立得」或「十二個月」看得到這句話。

<img src="iphone-test/06-caption.png" width="300" alt="06-caption">

### S11. 改標題

- **操作：** 按右上的「Aa」（標題），改標題和副標 → 「完成」。
- **要看：** 影片開頭的標題跟著改。

<img src="iphone-test/07-title.png" width="300" alt="07-title">

### S12. 製作影片

- **操作：** 選一個你喜歡的模板，按「製作影片」。**不要切到別的 App、不要按電源鍵。** 順便記下花了幾秒。
- **要看：** 百分比一直往上、螢幕不會自己變暗、手機沒有閃退。

<img src="iphone-test/08-exporting.png" width="300" alt="08-exporting">

### S13. 影片做好了

- **操作：** 看一下畫面上的影片，然後按「儲存到相簿」。
- **要看：** 出現「影片做好了」，影片會自動播放。

<img src="iphone-test/09-done.png" width="300" alt="09-done">

### S14. 儲存影片

- **操作：** 在跳出的分享選單選「儲存影片」。
- **要看：** 有「儲存影片」這個選項，按了之後網頁顯示「已分享」。如果沒有這個選項或分享失敗，改按「下載影片檔」，並回報。

沒法自動截圖：這是 iOS 系統的分享選單。

### S15. 在「照片」App 檢查

- **操作：** 打開「照片」App，播放剛存的影片。
- **要看：** 能播放、直式滿版（9:16）、沒有聲音是正常的。顏色和原照片差不多（不泛白、不偏灰）。每一段都有 `wrappeds.com`，標題和你寫的句子正確。

沒法自動截圖：這是 iOS 系統的「照片」App。

### S16. 回首頁

- **操作：** 回到 Safari，按右上「做新的」。第一次會跳出「加到主畫面」說明，看完按「知道了」。
- **要看：** 說明裡的「分享」「加入主畫面」和你的 Safari 上看到的字一不一樣（**待實機確認**）。

<img src="iphone-test/11-home-screen-sheet.png" width="300" alt="11-home-screen-sheet">

### S17. 紀錄還在

- **操作：** 把 Safari 這一頁重新整理。
- **要看：** 首頁出現「我做過的影片」，有剛剛那支：模板、張數、日期正確。

<img src="iphone-test/12-home-with-history.png" width="300" alt="12-home-with-history">

### S18. 重新打開紀錄

- **操作：** 點那一筆紀錄。再按右上的四個方塊圖示檢查。
- **要看：** 照片順序、寫的句子、標題、模板都和做影片時一樣。看完按「完成」，再按左上 ✕ → 確認回首頁。

<img src="iphone-test/05-photo-sheet.png" width="300" alt="05-photo-sheet">

### S19. 刪除紀錄

- **操作：** 在那一筆右邊按垃圾桶圖示 → 在確認框按「刪除」。
- **要看：** 那一筆消失；重新整理後也沒有回來。

<img src="iphone-test/13-history-list.png" width="300" alt="13-history-list">

<img src="iphone-test/21-delete-alert.png" width="300" alt="21-delete-alert">

### 如果製作失敗

看到下面這個畫面：截圖，按「再試一次」，並回報失敗前做了什麼。

<img src="iphone-test/10-failed.png" width="300" alt="10-failed">

## 第二輪：Threads 內建瀏覽器

### T1. 從 Threads 打開連結

- **操作：** 把測試網址貼在一則 Threads 私訊（傳給自己或同事）或貼文，在 Threads App 裡點它。
- **要看：** 網頁在 Threads 裡面打開（不是跳到 Safari）。

沒法自動截圖：這是 Threads App 的畫面。

### T2. 看提示橫幅

- **操作：** 不用按任何東西。
- **要看：** 最上面出現「你在 Threads 裡打開了這頁」。沒出現就截圖回報（辨認方式**待實機確認**）。

<img src="iphone-test/15-threads-banner.png" width="300" alt="15-threads-banner">

### T3. 照橫幅的步驟做

- **操作：** 點右上角 ⋯ → 用瀏覽器開啟（選單的位置和字樣**待實機確認**）。找不到就按橫幅的「複製網址」，自己貼到 Safari。
- **要看：** 能照著走到 Safari。記下 Threads 選單實際寫的字。在 Safari 裡沒有橫幅；紀錄和 Threads 裡是分開的（正常）。

沒法自動截圖：這是 Threads App 的選單。

### T4. 留在 Threads 裡試一次

- **操作：** 回到 Threads 的網頁，按「繼續在這裡做」→ 選 6 張 → 「製作影片」→ 試著「儲存到相簿」或「下載影片檔」。
- **要看：** 可能做得出來，也可能存不了。做好的畫面上要有 Threads 提示（第一張圖）。**存不了也算通過**，只要畫面有清楚告訴你改用瀏覽器打開，沒有卡住、空白或無限轉圈。如果整個不能做，應該看到下面第二張圖的畫面（上面同樣有 Threads 橫幅）。

<img src="iphone-test/20-threads-done.png" width="300" alt="20-threads-done">

<img src="iphone-test/14-unsupported.png" width="300" alt="14-unsupported">

## 通過標準

- Safari 第一輪每一步都符合「要看」，影片確實存進「照片」並能播放。
- Threads 第二輪：能做能存，或是指引清楚、知道要改用 Safari。

## 回報問題時請附上

- iPhone 型號
- iOS 版本
- 哪一步（例如 S14、T3）
- 截圖（影片問題請附影片本身）

## 其他畫面（不用特別測，供對照）

| 選不到 6 張 | 簡體中文首頁 | 找不到頁面 |
|---|---|---|
| <img src="iphone-test/03-too-few.png" width="220" alt="03-too-few"> | <img src="iphone-test/16-home-zh-cn.png" width="220" alt="16-home-zh-cn"> | <img src="iphone-test/17-404.png" width="220" alt="17-404"> |

| 授權與隱私 | 電腦版首頁 |
|---|---|
| <img src="iphone-test/18-licenses.png" width="220" alt="18-licenses"> | <img src="iphone-test/19-desktop-home.png" width="220" alt="19-desktop-home"> |

## 上線前實測 Grok Bot 和 Muse

請用有權使用的測試帳號，在 iPhone 上分別測 Grok Bot（X）和 Muse（Instagram、Threads）。記下裝置、iOS 版本、助理、來源、結果與失敗步驟。兩個助理都通過後再上線。

1. 在預覽站點「用 AI 做短片」，複製提示詞。正式站還沒有新版指南時，把提示詞中的網址換成預覽站的 `/agent.md`，並請助理用同一個站的預覽連結。
2. 在私人對話中貼上提示詞。第一次指定風格，第二次讓助理提議選項。確認助理能取得實際素材，無權讀取時會說明原因。
3. 讓助理更換開場、刪掉一張照片，再產生 ZIP 檔。確認收到的是檔案和預覽連結，過程不需要輸入參數。
4. 將 ZIP 儲存到「檔案」，不要解壓縮。在 Safari 打開預覽連結，選取剛才的檔案。確認預覽中的照片、順序、標題和風格符合要求。
5. 點「取消」，確認沒有新增歷史紀錄。再次選檔，點「完成」，調整效果、匯出並儲存影片，重開歷史紀錄確認內容。
