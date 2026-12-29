import { describe, expect, it } from 'vitest'
import { readMerchant } from '@/lib/ledger/merchant'

const nameOf = (raw: string) => readMerchant(raw)?.name
const keyOf = (raw: string) => readMerchant(raw)?.key

/** 同一家店的不同寫法 */
const SAME: [string, string[]][] = [
  ['Spotify', ['Spotify P1A2B3C4D5', 'Spotify P9F8E7D6C5']],
  ['Google One', ['GOOGLE *Google One', 'GOOGLE*G1AI103M', 'GOOGLE*GOOGLE ONE', 'GOOGLE*GOOGLE*ONE 05M', 'Google One']],
  ['Claude', ['ANTHROPIC* CLAUDE SUB', 'CLAUDE.AI SUBSCRIPTION']],
  ['蝦皮', ['樂購蝦皮', '樂購蝦皮股份有限公司']],
  ['momo', ['富邦ｍｏｍｏ－ＥＣ', 'ｍｏｍｏ']],
  ['Grab', ['GRAB', 'WWW.GRAB.COM']],
  // 帶序號的寫法也要先去掉序號再對照
  ['Netflix', ['NETFLIX.COM', 'Netflix.com', 'NETFLIX.COM 4259522985']],
]

/** 銀行寫的 → 畫面上的店名 */
const CLEANED: [string, string][] = [
  ['中油－南港站（Ｄ２１５Ｊ）', '中油-南港站'],
  // 銀行把括號截斷了
  ['中油－光復北路站（Ｄ２１７６', '中油-光復北路站'],
  ['臺北市政府警察局（網路', '臺北市政府警察局'],
  ['STEAMGAMES.COM 4259522985', 'STEAMGAMES.COM'],
  ['DNH*GODADDY#4080766775', 'DNH*GODADDY'],
  // 短的店號留著：不同分店是不同的店
  ['STARBUCKS STORE 25813', 'STARBUCKS STORE 25813'],
  ['WAL-MART #5092', 'WAL-MART #5092'],
  ['全家便利商店中視店', '全家便利商店中視店'],
  ['全家便利商店重陽店', '全家便利商店重陽店'],
  ['ＬａＬａｐｏｒｔ南港', 'LaLaport南港'],
  ['高鐵智慧型手機ＩＰｈｏｎｅ', '高鐵智慧型手機IPhone'],
  ['MOMOYAMA SUSHI', 'MOMOYAMA SUSHI'],
  ['ANTHROPIC', 'ANTHROPIC'],
  ['  Cafe   Example  ', 'Cafe Example'],
]

describe('readMerchant', () => {
  it.each(SAME)('%s 的每種寫法都是同一家', (name, spellings) => {
    for (const raw of spellings) expect(readMerchant(raw), raw).toEqual({ key: name.toLowerCase(), name })
  })

  it.each(CLEANED)('%s → %s', (raw, name) => {
    expect(readMerchant(raw)).toEqual({ key: name.toLowerCase(), name })
  })

  it('大小寫不同是同一個 key', () => {
    expect(keyOf('Example Shop')).toBe(keyOf('EXAMPLE SHOP'))
    expect(nameOf('EXAMPLE SHOP')).toBe('EXAMPLE SHOP')
  })

  it('沒有店名，或清完什麼都不剩，就是 null', () => {
    for (const raw of [null, '', '  ', '（網路）', '#4080766775']) expect(readMerchant(raw), String(raw)).toBeNull()
  })

  it('key 再讀一次還是同一個 key', () => {
    const all = [...SAME.flatMap(([, spellings]) => spellings), ...CLEANED.map(([raw]) => raw), 'FOO (BAR) 123456', 'SHOP 123456 (TW)']
    for (const raw of all) expect(keyOf(keyOf(raw)!), raw).toBe(keyOf(raw))
  })
})
