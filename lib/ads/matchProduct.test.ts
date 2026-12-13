import { describe, expect, it } from 'vitest'
import { buildDesigns, captionOf, designKey, matchCaption, normalize } from './matchProduct'

// Product names as they appear in orders, with units sold.
const designs = buildDesigns([
  { product_name: 'SIlicon', qty: 406 },
  { product_name: 'Silicon', qty: 260 },
  { product_name: 'Desert ', qty: 48 },
  { product_name: 'Desert Case', qty: 9 },
  { product_name: 'Shield Case', qty: 41 },
  { product_name: 'Ice Case', qty: 37 },
  { product_name: 'Half Butterfly', qty: 9 },
  { product_name: 'Butterfly', qty: 5 },
  { product_name: 'Texture', qty: 7 },
  { product_name: 'Sucker Pro', qty: 72 },
  { product_name: 'Le 2 Air', qty: 22 },
  { product_name: 'Clear Standcase', qty: 26 },
  { product_name: 'Standcase', qty: 7 },
  { product_name: 'Military', qty: 2 },
  { product_name: 'extra ', qty: 1 },
  { product_name: null, qty: 4 },
])

const match = (caption: string) => matchCaption(caption, designs)

describe('designs', () => {
  it('merges spellings into one design named by its tidiest best seller', () => {
    expect(designs.map((d) => d.name)).toEqual([
      'Butterfly', 'Clear Standcase', 'Desert', 'Half Butterfly', 'Ice Case', 'Le 2 Air', 'Shield Case', 'Silicon', 'Standcase', 'Sucker Pro', 'Texture',
    ])
  })

  it('leaves out designs that barely sold', () => {
    expect(designs.find((d) => d.key === 'military')).toBeUndefined()
    expect(designs.find((d) => d.key === 'extra')).toBeUndefined()
  })

  it('keys a design without "case" and reads silicone as silicon', () => {
    expect(designKey('Desert Case')).toBe('desert')
    expect(designKey('Case')).toBeNull()
    expect(designKey('16')).toBeNull()
    expect(normalize('Premium Silicone Case!! 🔥')).toBe('premium silicon case')
  })
})

describe('matchCaption (captions from real boosts)', () => {
  it('finds a design named in words or in a hashtag', () => {
    expect(match('Meet the Shield Case. \nBuilt for drops.\n#shieldcase #coversbee')).toEqual({ productName: 'Shield Case', matchedBy: 'caption' })
    expect(match('A flawless hold, a smooth feel. #le2air #leather #coversbee').productName).toBe('Le 2 Air')
    expect(match('Born from sand waves. Introducing the Desert Cases, Grab yours now!').productName).toBe('Desert')
    expect(match('Once you switch to silicone, there’s no going back.').productName).toBe('Silicon')
  })

  it('uses other names the store gives a design', () => {
    expect(match('New Drop: The Icy Case \n\nStylish, soft-touch phone case with a built-in lip gloss holder!')).toEqual({ productName: 'Ice Case', matchedBy: 'alias' })
    expect(match('The little thing that makes our day easier—Ice Case. #icecase #rhode')).toEqual({ productName: 'Ice Case', matchedBy: 'caption' })
  })

  it('picks the design named most often', () => {
    expect(match('Upgrade your phone with the rich texture and smooth grip of Desert Case. #desertcase').productName).toBe('Desert')
    expect(match('Introducing Sucker Pro. Grab yours now! #suckerpro #silicon').productName).toBe('Sucker Pro')
  })

  it('counts a longer name once, not the shorter name inside it', () => {
    expect(match('Glow like the moon, fly like a butterfly! Our Half Butterfly case! #halfbutterfly').productName).toBe('Half Butterfly')
    expect(match('The Butterfly Case is finally flying into your feeds').productName).toBe('Butterfly')
    expect(match('Meet the CoversBee Ultra Premium MagSafe Clear Standcase.').productName).toBe('Clear Standcase')
  })

  it('leaves sales and giveaways unmatched, and does not match inside words', () => {
    expect(match('Who says gifts are only from Santa? Christmas Sale cases at just Rs. 449/-')).toEqual({ productName: null, matchedBy: 'none' })
    expect(match('Nice price, office ready, #premiumsilicon')).toEqual({ productName: null, matchedBy: 'none' })
    expect(match('')).toEqual({ productName: null, matchedBy: 'none' })
  })
})

describe('captionOf', () => {
  it('prefers the caption and falls back to the ad name', () => {
    expect(captionOf({ caption: 'Full caption', name: 'Instagram post: Full...' })).toBe('Full caption')
    expect(captionOf({ caption: null, name: 'Instagram post: Meet the Shield Case...' })).toBe('Meet the Shield Case')
  })
})
