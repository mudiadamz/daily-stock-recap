// The words around money in a note: what went out, and what came in without a list of items. Only lists, no logic.

const either = (words) => words.trim().split(/\s*\|\s*|\s*\n\s*/).filter(Boolean).join("|");
const alone = (words, flags = "iu") => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${either(words)})(?![\\p{L}\\p{N}])`, flags);

// Money that goes out, whatever the stock is. Goods a shop may also sell (pulsa, bensin, token) are not here: those are asked about.
const PAID = `bayar|byr|bayarin|ongkos|biaya|sewa|gaji|upah|iuran|retribusi|cicilan|angsuran|nyicil|pajak|parkir|listrik|pengeluaran
  |uang keluar|duit keluar|keluar uang|keluar duit`;
// These also say that something came into the stock, so only with an amount and without a count.
const BOUGHT = "beli|beliin|belanja|belanjaan|blnj|kulakan|kulak|borong";
const BEFORE = "sudah|udah|udh|sdh|tadi|buat|untuk|utk|abis|habis";
export const STARTS_PAID = new RegExp(`^(?:(?:${BEFORE})\\s+)*(${either(PAID)})(?![\\p{L}\\p{N}])`, "iu");
export const STARTS_BOUGHT = new RegExp(`^(?:(?:${BEFORE})\\s+)*(${BOUGHT})(?![\\p{L}\\p{N}])`, "iu");
// Said about goods, so "parkir jaya 19 laku" is no parking fee.
export const HAS_STOCK_WORD = alone("laku|terjual|kejual|rusak|basi|sisa|tinggal|tambah|masuk|retur");
export const HAS_BOUGHT = alone(BOUGHT);
export const HAS_SOLD = alone("jual|jualan|penjualan|laku|terjual|kejual|dapat|dapet|untung|laba|omzet|omset");
// "bayar cash 20rb": the customer paid, that is not a bill.
export const WAYS_TO_PAY = new Set(["bayar", "byr", "bayarin", "cash", "tunai", "qris", "transfer", "tf", "trf", "lunas", "dp", "pas", "uang", "duit", "gopay", "ovo", "dana",
  "shopeepay", "bca", "bri", "bni", "mandiri"]);

// "Uang keluar", "Pengeluaran:": what is below or behind it went out.
const TITLE = "uang keluar|duit keluar|pengeluaran|pengeluarannya|pengeluaran uang";
export const OUT_TITLE = alone(TITLE);
export const OUT_TITLE_FIRST = new RegExp(`^\\s*(?:${TITLE})(?:\\s+(?:hari ini|tadi|warung|toko))?\\s*:\\s*(?=\\S)`, "iu");
export const SHOPPING_TITLE_FIRST = /^\s*(?:belanja|belanjaan|biaya|biaya-biaya)(?:\s+hari ini)?\s*:\s*/iu;

// In a note about money out, these make it unsure whether money really went out.
export const NOT_SURELY_OUT = alone(`belum|blm|batal|batalin|cancel|gajadi|gakjadi|jadi|kembalian|kembaliannya|kembali|kembaliin|dikembalikan|balikin|refund|retur
  |utang|hutang|ngutang|bon|kasbon|gratis|free|nanti|besok|bsk|jual|jualan|laku|terjual|kejual|omzet|omset|penjualan|pendapatan|pemasukan|masuk|terima|diterima
  |dibayar|dapat|dapet|untung|laba|sisa|diskon|potongan|tidak|tdk|gak|nggak|ngga|bukan|harusnya|rencana|mau`);
export const PAYS_DEBT = /^(?:(?:sudah|udah|udh|sdh|tadi)\s+)*(?:bayar|byr|bayarin|nyicil|lunasin|cicilan)\s+(?:\p{L}+\s+)?(?:utang|hutang|bon|kasbon)(?!\p{L})/iu;

// "jual 150rb": sales without saying of what. One of the first, and nothing but the others around it.
export const SALES = new Set(["jual", "jualan", "jualannya", "penjualan", "omzet", "omset", "omzetnya", "omsetnya", "pendapatan", "pemasukan", "laku", "terjual", "kejual",
  "dapat", "dapet", "dpt"]);
export const SALES_AROUND = new Set(["hari", "ini", "tadi", "pagi", "siang", "sore", "malam", "malem", "total", "totalnya", "jumlah", "jumlahnya", "uang", "duit", "masuk", "semua",
  "semuanya", "hasil", "kotor", "bruto", "toko", "warung", "dari", "hr", "alhamdulillah"]);
// Said of a whole day, and not of the item in front of it: "risol 4, laku 20rb".
export const DAY_SALES = new Set(["jualan", "jualannya", "penjualan", "omzet", "omset", "omzetnya", "omsetnya", "pendapatan", "pemasukan"]);
export const TOTALS = new Set(["omzet", "omset", "omzetnya", "omsetnya", "pendapatan", "total", "totalnya", "jumlah", "jumlahnya"]);
export const TOTAL_OUT = new Set(["total", "totalnya", "jumlah", "jumlahnya", "subtotal", "semua", "semuanya"]);
export const TOTAL_OUT_AROUND = new Set([...TOTAL_OUT, "pengeluaran", "pengeluarannya", "keluar", "uang", "duit", "belanja", "belanjaan", "hari", "ini", "biaya"]);

// Lines of this page's own recap that are about money. Pasted as opening stock they are no goods.
export const SALES_NAMES = { alone: "Jualan", other: "Jualan lain", rest: "Belum dirinci" };
export const RECAP_MONEY = new RegExp(`^(?:(?:${Object.values(SALES_NAMES).join("|")})\\s*=\\s*\\d|sisa uang(?!\\p{L}))`, "iu");
