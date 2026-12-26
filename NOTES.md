# NOTES

## Status

v0.2.0, 2026-12-24. The page works and is live: https://stok.admuiux.com. It shows this repository's GitHub Pages site. The code is at https://github.com/mudiadamz/daily-stock-recap; every push to `main` puts it online again.

The first address, https://sisa-stok.vercel.app, stays online as it is, without a redirect: notes are saved in the browser under the address they were typed at, so whoever started there keeps them only there. A push to `main` updates it too. Do not remove `vercel.json`, `.vercelignore` or the Vercel project; `.vercelignore` keeps everything the page does not need off that address.

v0.2.0 adds money that goes out, what is left of the day's money, sales without items ("jual 150rb") and the month. Tested with Node 22.24 (170 tests) and headless Chrome at 360 and 320 px wide: everything listed below again, and an expense typed between the sales, moved and moved back, an expense without an amount, more out than in, closing with a double tap, undoing, two closes on one date, a day closed the next morning, a new month, clearing and undoing it, a tab that missed the closing, full, blocked and damaged storage, and a value that v0.1.1 really saved (`tests/data/`). No sideways scroll, no console error.

The steps of the film (`docs/demo-steps.json`) were run on v0.1.1 and on v0.2.0 side by side: the same texts and numbers in the same places. The only difference is the small "+ Uang keluar" above the sales, so the film stays.

v0.2.0 was checked on https://stok.admuiux.com in headless Chrome at 360 px: the example, a day with an expense moved out of the sales and three more typed, closing, reload with the month still there, undoing. No error, no sideways scroll, all 37 files answer 200, no other host asked. The same steps pass on the first address.

v0.1.0 and v0.1.1 were tested with Node 22.24 (121 tests) and headless Chrome on Windows 11 at 360 and 320 px wide: the example, a full day, closing it with a double tap, undoing, the next day, a day later, reload, two tabs, sending and copying, blocked, full, missing and damaged storage, and a messy day with 35 questions. Also looked at: the example at 1280 px, and the picture of a day with 42 items. No sideways scroll, no console error, no request to another host. Not yet tried on a real phone.

With v0.1.0 the same browser check was run on the first live address, 360 and 320 px wide, and one evening was typed there by hand at 360 px: the example, a day with a typing mistake, its question, the text copied, the picture, closing, undoing, reload. No error, no other host asked.

v0.1.1 was checked on https://stok.admuiux.com in headless Chrome at 360 px wide: the example, a day typed by hand with "Bandung 40100" in it, closing, reload with the notes still there. No error, no sideways scroll, all 30 files answer 200, no other host asked. The same steps pass on the first address, which answers 200 without a redirect.

HTML, CSS and scripts together are 260 KB.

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
- Money out: a third note, closed behind "+ Uang keluar". Every expense is listed with its amount, or asked about. It never changes the stock.
- An expense between the sales ("bayar listrik 50rb") is not counted as a sale. One tap moves it to the third note, and that can be undone.
- "jual 150rb" alone is the sales of the day. Next to items it is asked: their total, or extra money?
- Money in, money out and what is left, on the page, in the text and in the picture. Never called profit. Without an expense all of that stays away.
- The month: closing a day keeps its date, in and out. Totals, the days, the months before, and a text to send. Undoing a close takes its record back.
- 170 `node --test` tests. For v0.2.0 they were written first too (commit `e14b37a`). Of the first 121, 78 were written before any code (commit `8e957d6` holds them, failing). `tests/generated-days.test.js` makes up days where the right answer is known: asking is fine, a wrong number without a question is not. The same for made-up expenses and for three months of closed days.

## Left

- Real phones: the share sheet, the keyboard, and saving a picture inside the browsers of other apps were only simulated.
- The page says that notes can disappear on an iPhone (twice, because the first one gives way once someone has notes): Safari may delete what a site saved after seven days of Safari use without a visit to that site (https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/). Not tried on a real iPhone.
- Nobody who runs a warung has tried it. "Clear in ten seconds" is judged from screenshots.
- The preview of a shared link (`docs/og.png`) is checked by its tags and its size, not yet by sending the link in WhatsApp.
- Only the day before is kept whole, for undoing and sending again. Of older days only the date and the money are left, not the goods. There is no total for a week.
- Days closed before v0.2.0 are not in the month.
- The month is in this browser only. There is no way yet to take it to another phone, except as text.
- "beli risol 10 30rb" can come into the stock or go out as money, not both with one answer.
- One answer about "for all, or for one" holds for every expense in the note, as it does for prices.
- An open question about an expense also marks the total of the sales as not complete.
- Two sums with the same result on one line ("risol 4+2, kopi 5+1") are counted right, but a question about the second shows the first one's text ("kopi 4+2").
- Debts ("utang Bu Sri 20rb") are shown as not read. They are never counted.
- A recap pasted back as opening stock gives what was left, but not the prices.
- Profit is not there: what was bought today is not what today's sales cost.
- Two tabs share one day: the last change wins, but a tab that missed a closing goes on with the closed day instead of taking it back.
- With 40 items a key press takes 0.15 to 0.4 s in Chrome slowed down six times, with v0.1.1 and v0.2.0 alike when measured one after the other (0.1 s was measured on a quieter computer). Counting alone takes about 7% longer than in v0.1.1. Fine for a warung, slow for a shop with hundreds of items.
- The browser check and the script that draws `docs/og.png` are in `.work/`, which is not in the repository. The film can be made again from `docs/demo-steps.json`.

## How it is put together

- `src/chat-receipt/` holds modules copied unchanged from the chat-receipt project at commit `edfec9f` (v0.2.0), without its order list: the chat parser (`parse-order`, `split-line`, `place`, `order-item`, `order-tokens`, `order-words`, `two-lines`, `number-words`, `amounts`) and `format`, `wrap-text`, `dom`. To update them, copy them again; nothing in them is edited here.
- There is no second parser. A thin layer swaps the words of a stock note ("laku", "tambah", "sisa", "habis") and the names already in the stock for stand-in words, lets the copied parser read the line, and puts them back.
- The records of the month are in the same saved value as the notes. Two values could be saved half: a day that is open again, but already in the month.
- `read-money.js` reads amounts with the copied parser and takes the money out of the sales before `read-notes.js` reads them. `count-money.js` counts it, `month.js` adds up the days.
- The notes are the only truth. Answers to questions are kept beside them, never written over what the person typed.

## Hardest decision

What to do with "tambah risol 10, kopi 2, teh 1". It can mean that all three came in, or that only the risol did and the others were sold. Both are normal ways to write, and the wrong one puts a wrong number into tomorrow's opening stock, where nobody sees it any more. Guessing the usual reading would have made the page quieter. It asks instead, one question for the whole line. The same rule decides everything else: a question is allowed, a wrong number without a question never is. "Tutup hari" stays off until nothing is open.

On the page: what may disappear. The headline, the privacy sentence and the hints pushed the one number people come for below the first screen. Now they give way after the example, after a reload and after closing, but never while typing, because the box would jump away under the finger. The privacy sentence moved next to "Kosongkan semua catatan".

For v0.2.0: when a line between the sales is an expense. "bayar listrik 50rb" surely is one, "beli gas 22rb" too, unless gas is in the stock, and "plastik 5rb" can be either. Moving the clear ones by itself would have been quicker, and once in a while wrong without anyone noticing. So nothing moves without a tap, but several go with one. The words that already said something about the stock keep saying it; they only got one more answer.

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
- "beli bahan total 5rb + 5.000 plastik" was read as one expense of 5.000 without a question: "plastik" is also a unit, so 5.000 of them. Made-up notes found it, not the tests written by hand.
- "parkir jaya 19 laku" was taken for a parking fee. Comparing v0.1.1 and v0.2.0 on 5,000 made-up notes showed it. What still differs there is meant to: a "total 20rb" without items, and parking.
- The first negative amount was red, like something that is wrong. Buying for three days is not, so it has the colour of every other amount.
- "beli bahan buat tiga hari 260rb" was asked as three pieces. Seen only because it was typed for a picture.
