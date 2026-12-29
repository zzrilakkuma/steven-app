import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { isCathayChargeMail, parseCathayMail } from '@/lib/mail/cathayMail'

// fixture 的結構照真的通知信，卡號、店名、金額都是編的
const fixture = (name: string) => readFileSync(path.resolve(__dirname, '../fixtures/mail', name), 'utf8')

describe('parseCathayMail', () => {
  it('一封信裡每一筆都讀出來，卡號管到下一個卡號為止', () => {
    const { charges, problems } = parseCathayMail(fixture('cathay-two-cards.html'))
    expect(problems).toEqual([])
    expect(charges).toEqual([
      { cardLast4: '4321', cardKind: '正卡', mobileLast4: null, authorizedOn: '2026-12-24', authorizedTime: '18:05', region: 'TW', currency: 'TWD', amount: 449, merchant: '假想購物股份有限公司', category: '家具家飾裝潢' },
      { cardLast4: '4321', cardKind: '正卡', mobileLast4: '9900', authorizedOn: '2026-12-24', authorizedTime: '20:37', region: 'TW', currency: 'TWD', amount: 1300, merchant: '虛構交通有限公司', category: '交通∕運輸' },
      { cardLast4: '4321', cardKind: '正卡', mobileLast4: '9900', authorizedOn: '2026-12-23', authorizedTime: '08:12', region: 'TW', currency: 'TWD', amount: 190, merchant: null, category: '餐飲' },
      { cardLast4: '8765', cardKind: '附卡', mobileLast4: null, authorizedOn: '2026-12-24', authorizedTime: '23:59', region: 'JP', currency: 'TWD', amount: 12345, merchant: 'SAMPLE STORE & CAFE', category: '百貨' },
    ])
  })

  it('外幣照信上的幣別記下來，看不懂的那幾筆說是第幾筆，其他照收', () => {
    const { charges, problems } = parseCathayMail(fixture('cathay-odd.html'))
    expect(charges.map((c) => [c.currency, c.amount])).toEqual([
      ['US$', 13],
      ['TWD', 60],
    ])
    expect(problems).toEqual(['第 2 筆的授權日期或時間看不懂', '第 3 筆的金額看不懂'])
  })

  it('不是消費通知的 HTML：沒有消費，並說找不到表格', () => {
    expect(parseCathayMail('<table><tr><td>本期帳單</td></tr></table>')).toEqual({ charges: [], problems: ['信裡找不到消費的表格'] })
    expect(parseCathayMail('')).toEqual({ charges: [], problems: ['信裡找不到消費的表格'] })
  })

  it('不存在的日期不收', () => {
    const html = fixture('cathay-two-cards.html').replaceAll('2026/12/24', '2026/02/30')
    expect(parseCathayMail(html).charges.map((c) => c.authorizedOn)).toEqual(['2026-12-23'])
  })
})

describe('isCathayChargeMail', () => {
  it('只認國泰那個寄件網域加上主旨', () => {
    const subject = '國泰世華銀行消費彙整通知（請勿直接回覆）'
    expect(isCathayChargeMail('service@pxbillrc01.cathaybk.com.tw', subject)).toBe(true)
    expect(isCathayChargeMail('Service@PXBILLRC01.cathaybk.com.tw', subject)).toBe(true)
    expect(isCathayChargeMail('service@pxbillrc01.cathaybk.com.tw.example.com', subject)).toBe(false)
    expect(isCathayChargeMail('someone@example.com', subject)).toBe(false)
    expect(isCathayChargeMail('service@pxbillrc01.cathaybk.com.tw', '信用卡電子帳單')).toBe(false)
  })
})
