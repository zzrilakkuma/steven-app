// webpack loader：把 React 後來修掉的一行補進 Next 15.5 內建的 React（issue #18）。
//
// 一個 transition 停在 root（沒有新的 Suspense 邊界可以先顯示 loading）等一塊 RSC 資料，
// 資料剛好在 render 讓出的那幾毫秒到了，React 掛上通知時它當場解開，通知在 render 進行中就回來。
// 這一版的 pingSuspendedRoot 遇到這個情況什麼都不做，通知掉了，那次導覽就永遠不會 commit：
// 同一頁只換網址參數的連結點了不換頁。Next 16 內建的 React 會記下這個通知，這裡補的就是那一行。
//
// Next 升到內建的 React 已經修好的版本時，build 會停在下面的錯誤：把這個檔案和 next.config.ts 裡的規則一起刪掉。
const DROPS_PING = `      ? 0 === (executionContext & 2) && prepareFreshStack(root, 0)
      : (workInProgressRootPingedLanes |= pingedLanes),`
const KEEPS_PING = `      ? 0 === (executionContext & 2)
        ? prepareFreshStack(root, 0)
        : (workInProgressRootPingedLanes |= pingedLanes)
      : (workInProgressRootPingedLanes |= pingedLanes),`

module.exports = function reactPingBackport(source) {
  const parts = source.split(DROPS_PING)
  if (parts.length !== 2) {
    throw new Error(
      'lib/build/reactPingBackport.cjs：Next 內建的 React 裡找不到要補的那一行（pingSuspendedRoot）。' +
        'Next 換版本了：新版已經修好就刪掉這個 loader 和 next.config.ts 的規則，還沒修好就照新的程式碼更新這裡。',
    )
  }
  return parts.join(KEEPS_PING)
}
