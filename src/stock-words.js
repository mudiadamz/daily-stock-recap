// The words around the items in a stock note. Only lists, no logic.

// What happened to an item. Longer phrases come before the words they contain.
export const PHRASES = [
  ["stock", "sisa kemarin|sisa kmrn|sisa semalam"],
  ["empty", "laku habis|habis laku|habis terjual|terjual habis|laku semua|terjual semua|stok habis|sold out|soldout|habis|abis|ludes|kosong"],
  ["left", "(?:belum|blm|tidak|tdk|gak|ga|nggak|ngga) (?:laku|terjual)|sisa stok|sisa stock|stok sisa|stok akhir|sisanya|sisa|tersisa|nyisa"
    + "|tinggal|masih ada|masih"],
  ["added", "stok masuk|stok baru|stok tambahan|barang masuk|barang datang|barang baru|tambah stok|tambahan|tambahin|tambah|ditambah|nambah"
    + "|masuk|restock|restok|re-stock|kulakan|kulak|produksi|bikin lagi|bikin|buat lagi|datang|dateng"],
  ["lost", "rusak|basi|busuk|pecah|tumpah|hilang|ilang|expired|kadaluarsa|kedaluwarsa|gosong|tidak dijual|dimakan sendiri|makan sendiri"
    + "|dimakan|dipakai sendiri|dipake sendiri|pakai sendiri|dibuang|buang|gratisan|gratis|bonus|dikasih|kasih|sedekah|tester|sampel"],
  ["stock", "stok awal|stock awal|stok pagi|persediaan awal|persediaan|stok|stock"],
  ["sold", "laku terjual|yang laku|yg laku|laku|terjual|kejual|penjualan|jualan|jual|sold|keluar"],
  ["unsure", "beli|belanja|retur|return"], // bought by the shop or from the shop? brought back by whom?
  ["said", "sudah bayar|udah bayar|sdh bayar|lunas|cash|tunai|qris|transfer|tf|ada|ready|redi|jumlahnya"], // changes nothing
];

// "belum habis" is not sold out.
export const NOT_YET = "belum|blm|hampir|mau|tidak|tdk|gak|ga|gk|nggak|ngga|enggak|jangan";

// A line with one of these is not about an item that was sold.
export const NOT_SOLD = /(?:^|[^\p{L}])(?:batal|batalin|cancel|jadi|belum|blm|jam|pukul|hutang|utang|bon|bayar|kurang|kembali|kembalian|uang|duit|rek|total)(?![\p{L}])/iu;

// These start a line that is a title, not an item.
export const TITLE_WORDS = new Set(["rekap", "rekapan", "laporan", "catatan", "nota", "daftar", "update", "list"]);

// In a heading next to "laku" or "stok": "Laku hari ini", "Rusak atau hilang".
export const HEADING_WORDS = new Set(["hari", "ini", "tadi", "barang", "item", "tanggal", "tgl", "hr", "atau", "dan", "toko", "warung",
  "kemarin", "kmrn", "alhamdulillah", "jum'at", "ahad", "tutup", "buka", "akhir", "awal", "total", "per"]);

const MONTHS = "jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|juni?|juli?|agu(?:stus)?|agt|ags|sept?(?:ember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?";
export const DATES = new RegExp(
  `(?:(?:tgl|tanggal)\\.?\\s*)?(?:\\d{1,2}\\s*(?:${MONTHS})(?![\\p{L}\\p{N}])(?:\\s*'?\\d{2,4})?|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})`
  + "|(?:tgl|tanggal)\\.?\\s*\\d{1,2}(?:\\s*[/-]\\s*\\d{1,2})?(?![\\d.,])", "giu",
);

// "total laku 26rb", "omzet 26rb": the total of the day, to compare with.
export const DAY_TOTAL = /(^|[^\p{L}])(?:(?:total|jumlah)\s+(?:laku|terjual|penjualan|jualan|uang|omzet|omset|pendapatan|hari ini)(?:\s+hari ini)?|omzet|omset|pendapatan)(?=\s*[:=]?\s*(?:rp|\d))/giu;

// "risol 20 harga 5rb" in the opening stock is the price of one.
export const PRICE_OF_ONE = /(\d[^,;\n]*?)\s*(?:harganya|harga|hrg|hrga)\s*[:=]?\s*(?=(?:rp|\d))/giu;
