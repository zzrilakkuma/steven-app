import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseDetailPage, parseGenderText, parseWindowText } from '../../lib/591/detailPage'
import { ParseError } from '../../lib/591/types'

const load = (name: string) =>
  readFileSync(join(__dirname, '../fixtures/591', `detail-${name}.html`), 'utf8')

describe('parseDetailPage', () => {
  it('normal: 座標在台北範圍、有照片、電梯讀頁面欄位', () => {
    const d = parseDetailPage(load('normal'))
    expect(d.gone).toBe(false)
    expect(d.lat).toBeGreaterThan(24.9)
    expect(d.lat).toBeLessThan(25.2)
    expect(d.lng).toBeGreaterThan(121.4)
    expect(d.lng).toBeLessThan(121.7)
    expect(d.elevator).not.toBe('unknown')
    expect(d.photoUrls.length).toBeGreaterThan(0)
    expect(d.photoUrls.every((u) => u.startsWith('https://'))).toBe(true)
    expect(new Set(d.photoUrls).size).toBe(d.photoUrls.length)
  })

  it('rooftop: 電梯與頁面「電梯」欄位一致（無）', () => {
    expect(parseDetailPage(load('rooftop')).elevator).toBe('no')
  })

  it('電梯欄位為「有」時回 yes', () => {
    const html = load('normal').replace(
      /(>電梯<\/span><span class="value"[^>]*><!----><span[^>]*>)無/,
      '$1有',
    )
    expect(parseDetailPage(html).elevator).toBe('yes')
  })

  it('gender: 標題含「限女」→ female；其他頁沒線索 → unknown', () => {
    expect(parseDetailPage(load('gender')).genderRestriction).toBe('female')
    expect(parseDetailPage(load('normal')).genderRestriction).toBe('unknown')
  })

  it('nearestMetro: 取最近的捷運站，沒有就 null', () => {
    expect(parseDetailPage(load('gender')).nearestMetro).toEqual({ name: '麟光站', meters: 645 })
    expect(parseDetailPage(load('normal')).nearestMetro).toBeNull()
  })

  it('xizhi 可解析', () => {
    const d = parseDetailPage(load('xizhi'))
    expect(d.gone).toBe(false)
    expect(d.lat).toBeGreaterThan(25.0)
  })

  it('gone: 不存在/下架頁 → gone true，其他欄位為空', () => {
    const d = parseDetailPage(load('gone'))
    expect(d).toEqual({
      lat: null, lng: null, elevator: 'unknown', genderRestriction: 'unknown', outsideWindow: 'unknown',
      photoUrls: [], nearestMetro: null, gone: true,
    })
  })

  it('gone 偵測容忍多種說法', () => {
    for (const t of ['此物件已下架', '該房屋已關閉', '找不到此頁面', '物件不存在']) {
      expect(parseDetailPage(`<html><body>${t}</body></html>`).gone).toBe(true)
    }
  })

  it('有 __NUXT__ 但沒有詳細資料結構 → ParseError，不回全 unknown', () => {
    const html = '<html><script>window.__NUXT__=(function(a){return {data:{},state:{}}}(0))</script></html>'
    expect(() => parseDetailPage(html)).toThrow(ParseError)
  })

  it('沒有 __NUXT__ 也不像下架頁（例如被擋）→ ParseError', () => {
    expect(() => parseDetailPage('<html><body>hello</body></html>')).toThrow(ParseError)
  })

  it('電梯欄位值不是有/無時回 unknown，不退回設備清單', () => {
    const payload = '{data:{k:{data:{title:"t",positionRound:{lat:"25.05",lng:"121.5",data:[]},service:{facility:[{key:"lift",active:1}],descData:[]}}}}}'
    const html = `<html><body><span>電梯</span><span class="v"><!----><span>無(需爬樓梯)</span></span><script>window.__NUXT__=${payload}</script></body></html>`
    expect(parseDetailPage(html).elevator).toBe('unknown')
  })

  it('只有 script 內提到「已下架」不算 gone', () => {
    const html = '<html><head><title>591</title></head><body><script>var s="已下架"</script><p>hi</p></body></html>'
    expect(() => parseDetailPage(html)).toThrow(ParseError)
    const nuxt = '<html><title>x</title><script>window.__NUXT__=(function(a){return {data:{}}}(0))</script><script>var s="已下架"</script></html>'
    expect(() => parseDetailPage(nuxt)).toThrow(ParseError)
  })

  it('有 __NUXT__ 無詳細資料但 <h1> 寫已下架 → gone', () => {
    const nuxt = '<html><title>x</title><h1>物件已下架</h1><script>window.__NUXT__=(function(a){return {data:{}}}(0))</script></html>'
    expect(parseDetailPage(nuxt).gone).toBe(true)
  })
})

describe('parseGenderText', () => {
  it.each([
    ['不限女', 'unknown'],
    ['不限男女', 'none'],
    ['男女生皆可', 'none'],
    ['女生勿擾', 'unknown'],
    ['限女', 'female'],
    ['男女皆可', 'none'],
    ['僅限女性', 'female'],
    ['女生限定', 'female'],
    ['限男', 'male'],
    ['僅限男生', 'male'],
    ['限女 限男', 'unknown'],
    ['限女 … 男女皆可', 'female'],
    ['', 'unknown'],
  ] as const)('%s -> %s', (text, want) => {
    expect(parseGenderText(text)).toBe(want)
  })
})

describe('parseWindowText', () => {
  it.each([
    ['整面大窗光線佳', 'stated'], ['（沒有陽台）高樓層採光和通風不錯', 'stated'], ['有陽台', 'stated'],
    ['本房無對外窗', 'none'], ['房間沒有窗戶', 'none'],
    ['衛浴有對外窗', 'unknown'], ['浴室無對外窗', 'unknown'], ['交通方便', 'unknown'], ['沒有陽台', 'unknown'],
  ])('%s → %s', (text, want) => expect(parseWindowText(text)).toBe(want))
})
