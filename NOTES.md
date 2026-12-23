# NOTES

## Status

Started 2026-12-23. Not published. The plan below shows how far it is.

## The five checks (written before any code)

1. **One plain sentence**: "Ketik yang laku hari ini, langsung tahu sisa stok dan uangnya." No technical word; "stok" and "laku" are what a warung says. Passes.
2. **A link that works on a phone in ten seconds**: one page, no install, no sign-up, a "Coba contoh" button. The first shape did not pass: it needed the whole opening stock before it showed anything. Changed: with only the sales typed it already gives the total and the text to send, and says that what is left needs the opening stock.
3. **Ends in something they send on**: a text ready for WhatsApp, and the same recap as a picture. Passes.
4. **Many people meet it weekly**: daily, at closing time. Seen in real Threads posts on 23 Dec 2026: a spreadsheet that said 12 while the shelf had 8, because the notes are typed in only in the afternoon; an owner losing hours on stock and sales recaps; income and expenses kept in the phone's notes. Passes.
5. **One thing, done in a day or two, with a twist**: passes, see below.

### What exists already (looked up on 23 Dec 2026)

- **ClickUp inventory tracker**: free, no sign-up, kept in the browser. A form per item (name, SKU, quantity, location, category, cost), in English, no sales, gives CSV or JSON.
- **CatatWA**: sales typed as chat ("jual 3 gamis 450rb"). Needs a WhatsApp number and an account, 30 entries a month for free, and the data is on their server. Its page does not say that a sale lowers the stock.
- **RekapLive**: orders with a product master. Sign-up, 7 days free, needs a connection.
- **Majoo**: sends a daily text to WhatsApp, as a paid addition to its cash register.
- **Kasmini Stok**: an iPhone app with a product catalogue, paid once.
- Spreadsheet templates: opening stock + in - out, one row per item, on a phone screen.
- Could not be read, so nothing is claimed about them: Onstock, Cekkas, Catatan Penjualan (Google Play), Wong Cilik Digital.

**The twist**: no product form, no catalogue, no account. Two notes, the way people already write them, and tomorrow the first one is already filled in. When the shelf does not agree ("sisa 8"), it says so and asks what happened to the difference.

## Plan

- [x] (a) The five checks and this plan
- [x] (b) The rules, test-first
  - [x] Failing tests: reading notes, similar names, counting a day, closing and undoing, storage, recap text
  - [x] The code until they pass
  - [x] Many made-up but realistic notes; every wrong reading becomes a test
- [ ] (c) The page, and a check in headless Chrome at 360 and 320 px: the example, a full day, the next day, reload, no sideways scroll, no console error
- [ ] (d) README in Indonesian with a picture
- [ ] (e) Status, what is left, hardest decision, mistakes

## How it is put together

- `src/chat-receipt/` holds modules copied unchanged from the chat-receipt project at commit `40b1501` (v0.1.1): the chat parser (`parse-order`, `order-item`, `order-tokens`, `order-words`, `two-lines`, `number-words`, `amounts`) and `format`, `wrap-text`, `dom`. To update them, copy them again; nothing in them is edited here.
- There is no second parser. A thin layer swaps the words of a stock note ("laku", "tambah", "sisa", "habis") and the names already in the stock for stand-in words, lets the copied parser read the line, and puts them back.
- The two notes are the only truth. Answers to questions are kept beside them, never written over what the person typed.
