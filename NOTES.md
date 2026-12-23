# NOTES

## Status

v0.1.1, 2026-12-23. The page works and is live: https://stok.admuiux.com. It shows this repository's GitHub Pages site. The code is at https://github.com/mudiadamz/daily-stock-recap; every push to `main` puts it online again.

The first address, https://sisa-stok.vercel.app, stays online as it is, without a redirect: notes are saved in the browser under the address they were typed at, so whoever started there keeps them only there. A push to `main` updates it too. Do not remove `vercel.json`, `.vercelignore` or the Vercel project; `.vercelignore` keeps everything the page does not need off that address.

Tested with Node 22.24 (121 tests) and headless Chrome on Windows 11 at 360 and 320 px wide: the example, a full day, closing it with a double tap, undoing, the next day, a day later, reload, two tabs, sending and copying, blocked, full, missing and damaged storage, and a messy day with 35 questions. Also looked at: the example at 1280 px, and the picture of a day with 42 items. No sideways scroll, no console error, no request to another host. Not yet tried on a real phone.

With v0.1.0 the same browser check was run on the first live address, 360 and 320 px wide, and one evening was typed there by hand at 360 px: the example, a day with a typing mistake, its question, the text copied, the picture, closing, undoing, reload. No error, no other host asked.

v0.1.1 was checked on https://stok.admuiux.com in headless Chrome at 360 px wide: the example, a day typed by hand with "Bandung 40100" in it, closing, reload with the notes still there. No error, no sideways scroll, all 30 files answer 200, no other host asked. The same steps pass on the first address, which answers 200 without a redirect.

HTML, CSS and scripts together are 205 KB; the live address sends them as 76 KB.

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

## Done

- Two notes, "Stok awal" and "Laku hari ini". Everything is counted while typing: what is left, how it came to that, what it earned.
- Read as people write it: "laku", "tambah", "rusak", "habis", "semua habis", "sisa 8", headings, several items on one line, kilos and litres, prices like "5rb".
- Whatever is not certain is asked, at most three questions at a time, and can be taken back. Until then the recap itself says that it is not complete.
- "Sisa 8" that does not agree with the count asks what happened to the difference: sold too, broken or lost, or the count is right.
- "Tutup hari" makes what is left the opening stock, with its prices. A second tap changes nothing, and it can be undone.
- The recap as WhatsApp text and as a picture, both from the same data. The text can be pasted back as opening stock, without the prices.
- Sales without any stock already give a total and a recap.
- 121 `node --test` tests. 78 were written before any code (commit `8e957d6` holds them, failing). `tests/generated-days.test.js` makes up days where the right answer is known: asking is fine, a wrong number without a question is not.

## Left

- Real phones: the share sheet, the keyboard, and saving a picture inside the browsers of other apps were only simulated.
- Nobody who runs a warung has tried it. "Clear in ten seconds" is judged from screenshots.
- The preview of a shared link (`docs/og.png`) is checked by its tags and its size, not yet by sending the link in WhatsApp.
- Only the day before is kept, for undoing and sending again. There is no history, and no total for a week.
- Two sums with the same result on one line ("risol 4+2, kopi 5+1") are counted right, but a question about the second shows the first one's text ("kopi 4+2").
- Money that is not a sale ("bayar listrik 50rb", "utang Bu Sri 20rb") is shown as not read. It is never counted.
- A recap pasted back as opening stock gives what was left, but not the prices.
- Cost and profit are not there, only what was sold.
- Two tabs share one day: the last change wins.
- With 40 items a key press takes about 0.1 s in Chrome slowed down six times. Fine for a warung, slow for a shop with hundreds of items.
- The browser check and the script that draws `docs/og.png` are in `.work/`, which is not in the repository. The film can be made again from `docs/demo-steps.json`.

## How it is put together

- `src/chat-receipt/` holds modules copied unchanged from the chat-receipt project at commit `edfec9f` (v0.2.0), without its order list: the chat parser (`parse-order`, `split-line`, `place`, `order-item`, `order-tokens`, `order-words`, `two-lines`, `number-words`, `amounts`) and `format`, `wrap-text`, `dom`. To update them, copy them again; nothing in them is edited here.
- There is no second parser. A thin layer swaps the words of a stock note ("laku", "tambah", "sisa", "habis") and the names already in the stock for stand-in words, lets the copied parser read the line, and puts them back.
- The two notes are the only truth. Answers to questions are kept beside them, never written over what the person typed.

## Hardest decision

What to do with "tambah risol 10, kopi 2, teh 1". It can mean that all three came in, or that only the risol did and the others were sold. Both are normal ways to write, and the wrong one puts a wrong number into tomorrow's opening stock, where nobody sees it any more. Guessing the usual reading would have made the page quieter. It asks instead, one question for the whole line. The same rule decides everything else: a question is allowed, a wrong number without a question never is. "Tutup hari" stays off until nothing is open.

On the page: what may disappear. The headline, the privacy sentence and the hints pushed the one number people come for below the first screen. Now they give way after the example, after a reload and after closing, but never while typing, because the box would jump away under the finger. The privacy sentence moved next to "Kosongkan semua catatan".

## The mistakes

- All 78 tests were green and notes were still read wrong. "Semua habis" was ignored without a word, "risol 10 pagi" became another item, and "belum laku kopi 3" had to be learned. Trying realistic notes found them; they are tests now, in `tests/found-by-trying.test.js`.
- Days made up by a program found what trying by hand did not: one line with several items was counted wrong without asking, and "jus 7x 21.000" was multiplied again.
- The first browser check looked like a broken page: buttons never appeared, 30 seconds each. The page was fine. The small test server refused connections when many pages loaded at once.
- What is left was not on the first screen after "Coba contoh", only the money, while the headline promises both. No test could see that, a screenshot did.
- "surya 12 2 x 30.000" in the recap: the count could not be told from the name. Now "surya 12: 2 x 30.000".
- Every key press counted the whole day twice. It took 187 ms with 40 items on a slowed browser, now about half.
- The page is called Sisa Berapa and its first address said sisa-stok: `sisa-berapa.vercel.app` turned out to belong to someone else, seen only while publishing.
- The first preview picture cut "habis" in half behind the yellow bar. Only looking at it showed that.
- While removing answers to make a question shorter, "Ubah tulisannya" also went where it was the only way out: a typing mistake like "rsiol 3". It is back when nothing alike is in the stock, and two swapped letters are now recognised.
- A long note on one line was slow, and the newer parser alone did not cure it: this project's own layer also went through the whole line again for each item, when putting the typed words back and for "habis". `tests/long-notes.test.js` counts the letters read.
- With the newer parser "Bandung 40100" is no longer an item but "not read", and that made "risol 4 sisa 16" on the same line unread as well: "sisa" was distrusted whenever anything on the line was not read. All old tests were green; comparing old and new on made-up notes showed it. Now only a "sisa" that stands apart from its item is asked about.
