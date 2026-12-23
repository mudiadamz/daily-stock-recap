// The words an Indonesian order chat is made of. Only lists, no logic.

const words = (text) => new Set(text.trim().split(/\s+/));

// Counted things: "2 box risol", "3 pcs".
export const COUNT_UNITS = words(`
  pcs pc pce biji bj buah bh bks bungkus bgks box bok dus kotak ktk porsi prs pack pak pax pkt paket cup gelas gls
  botol btl toples loyang potong ptg lembar lbr ikat ekor ekr lusin kodi set mangkok mangkuk piring lsn prsi unit tangkai renceng pouch jar keping tusuk sachet
  renteng karton rim kantong plastik tray slop kaleng butir btr batang btg roll pasang psg sisir tandan buket slice
  kg kilo kilogram kilogramm ons liter ltr meter mtr`);

// A size when something else is counted: "2 beras 5kg".
export const WEIGHTS = words("kg kilo kilogram ons liter ltr meter mtr");

// "beras 5kg 70rb", "1/2 kg ayam 40rb", "kain 3 meter 60rb": per kilo or metre, or for all of it?
// Neither is the usual reading.
export const SOLD_BY_AMOUNT = words("kg kilo kilogram kilogramm ons liter ltr meter mtr");

// These may be halves: "1,5 kg", "1/2 lusin".
export const DIVISIBLE = new Set([...WEIGHTS, "lusin", "lsn", "porsi", "loyang"]);

// These mean the same as no unit at all: "3 pcs risol" is "3 risol".
export const PLAIN_UNITS = words("pcs pc pce biji bj buah bh");

// Different spellings of one unit, to compare "2 kg" with "28rb/kilo".
export const SAME_UNIT = new Map([
  ["kilo", "kg"], ["kilogram", "kg"], ["ltr", "liter"], ["mtr", "meter"], ["bks", "bungkus"], ["bgks", "bungkus"],
  ["bok", "box"], ["dus", "box"], ["kotak", "box"], ["ktk", "box"], ["prs", "porsi"], ["prsi", "porsi"], ["pak", "pack"], ["pkt", "paket"],
  ["gls", "gelas"], ["cup", "gelas"], ["btl", "botol"], ["ptg", "potong"], ["lbr", "lembar"], ["ekr", "ekor"],
  ["lsn", "lusin"], ["btr", "butir"], ["btg", "batang"], ["psg", "pasang"], ["mangkuk", "mangkok"],
]);

// A number with one of these is a size or a variant, so it belongs to the name.
export const SIZE_UNITS = words(`
  ml cc g gr gram grm cm mm m inch inci oz l watt rasa warna lapis tingkat susun sisi in1 up tahun thn th bulan bln`);
export const NUMBER_BELONGS_AFTER = words("isi level lv lvl no size ukuran uk type tipe seri varian grade ply ke");

// "2 buah naga" is dragon fruit, not two pieces of dragon.
export const FRUIT_AFTER_BUAH = words("naga potong campur segar beku pir apel mangga");

// Cut from both ends of a name: greetings, forms of address, "mau pesan ... ya".
export const FILLER = words(`
  halo hallo hai hay hi hello permisi punten kak kaka kakak ka kk bang abang bng bu ibu bun bunda pak bapak bpk min
  mimin admin mba mbak mbk mas sis sist gan bro om tante neng mau mo pengen pengin pingin ingin pesan pesen psn order
  orderan orderannya pesanan pesananku pesanannya beli minta mnta saya sy aku ak gw gue kita kami tolong tlg dong donk
  dongs ya yah y iya nya deh dah aja saja aj sih nih ini itu dulu juga jg lagi lg sekalian sama dan plus tambah tambahin
  tambahan nambah trus terus lalu untuk utk buat please pls makasih thanks ok oke siap dgn dengan yang yg mohon boleh
  bisa jadi list berikut harga harganya hrg seharga ambil masing satuan semua semuanya sebesar rupiah sebanyak bs
  assalamualaikum p udah sudah udh sdh eh oh wah minumnya minumannya makannya makanannya`);

// Everything before the last of these goes: "Rina mau pesan 2 risol".
export const ORDER_VERBS = words("pesan pesen psn order beli mau mo minta mnta tambah tambahin nambah ambil");

// Days, only cut in front of an item: "besok pagi 2 risol".
export const DAY_WORDS = words(`
  besok bsk nanti lusa pagi siang sore malam malem hari senin selasa rabu kamis jumat sabtu minggu ini depan`);

// After an item these start another sentence: "2 risol 5rb kirim jam 10".
export const TAIL_WORDS = words(`
  kirim kirimnya kirimin dikirim antar anter antarnya diantar dianter diambil diambilnya ambilnya buat untuk utk jam
  pukul tgl tanggal alamat alamatnya jl jln nanti besok bsk lusa catatan note nb nanya bayar bayarnya transfer tf trf sisa sisanya`);

// With one of these, a number is not about an item, so the line goes to the reader.
export const NOT_AN_ITEM = words(`
  jam pukul tgl tanggal rt rw jl jln jalan gg gang blok blk telp telpon telepon hp wa nohp rek rekening norek transfer
  trf tf ditransfer transferan bayar dibayar bayarnya uang uangnya duit duitnya kembalian kembaliannya kembali orang org
  bca bri bni bsi mandiri gopay ovo dana shopeepay qris alamat alamatnya lantai kamar meja batal batalin cancel dicancel
  ganti diganti ubah diubah tukar kurangi dikurangi kurangin sisa sisanya termasuk include incl trmsk menit mnt
  km berapa brp budget bajet nomor nomer kemarin kmrn gajadi gakjadi maksimal minimal max kembaliin lunas lebih lebihnya
  kelebihan minus refund utang hutang utangnya titip poin gratis bonus
  bukan kalau kalo klo`);

// Where to bring it. The numbers behind these on the same line are house numbers and postcodes.
export const PLACE_WORDS = words(`
  kirim kirimnya kirimin dikirim antar anter diantar dianter alamat alamatnya jl jln jalan rt rw gg gang blok kodepos ke`);

// Asking, not ordering, unless the line also says how many.
export const ASKING = words("ada masih adakah apa apakah kah gimana kapan");

export const GREETINGS = words(`
  halo hallo hai hay hi hello permisi punten selamat pagi siang sore malam malem met p assalamualaikum assalamu'alaikum
  asalamualaikum waalaikumsalam salam ass`);

// A line without a number is only talk when one of these is in it ...
export const TALK_ANYWHERE = words(`
  makasih mksh mksih makasi terimakasih terima kasih trims thanks thank thx tq suwun nuhun ditunggu tunggu kirim kirimnya
  kirimin dikirim antar anter diantar dianter diambil transfer tf trf bayar bayarnya cod kapan berapa brp alamat alamatnya
  ready bisa boleh maaf sorry gimana selamat semoga lancar laris total totalnya jumlah ongkir ongkirnya diskon dp rekening
  rek qris lunas atas a/n sampai nyampe sampe jam foto lihat liat info katalog menu daftar`);

// ... or starts it: "yang pedas ya", "jangan pakai saus".
export const TALK_FIRST = words(`
  yang yg jangan jgn tanpa gak ga gk nggak ngga enggak tidak tdk kalau kalo klo pakai pake udah sudah sdh dah belum blm
  cukup segitu itu ini ok oke okay okey okee siap sip baik noted ada masih nanti besok bsk lusa hari nama ke di dari
  sama2 sama-sama biar supaya karena soalnya semuanya semua mohon untuk utk buat rumah rumahnya sisa sisanya tulis
  tulisan tulisannya ucapan ucapannya less pesanan orderan`);

// For a name alone on a line, with its price on the next. With one of these the line is talk, an address or a
// heading, not the name of an item. Some only say so in front: "rumah Bu Tuti", but "sepatu sekolah".
export const NEVER_IN_A_NAME = words(`
  perumahan perum komplek kompleks apartemen apartment kelurahan kecamatan kabupaten cluster
  kayak biasanya sebentar bentar bntr kabar kabarnya kangen macet jemput otw banget bgt mantap mantul asik asyik
  dibungkus bungkusin dipisah pisahin dikasih omitted disertakan`);
export const NEVER_STARTS_A_NAME = words(`
  rumah kantor sekolah masjid gedung ruko kost kosan kos desa dusun kota dekat sebelah seberang samping belakang
  rincian rekap rekapan detail nota invoice struk kuitansi catatan keterangan hujan`);
export const CITIES = words(`
  jakarta jaksel jakbar jaktim jakut jakpus bogor depok tangerang tangsel bekasi bandung cimahi cirebon semarang solo surakarta
  yogyakarta jogja yogya sleman bantul surabaya sidoarjo gresik malang medan palembang pekanbaru padang batam lampung makassar
  manado denpasar bali balikpapan samarinda banjarmasin pontianak`);

// For "Garut 44100", a place and its postcode. Without the towns that are also goods or everyday words: palu is a
// hammer, ambon a banana, kuningan brass, batu a stone.
export const MORE_CITIES = words(`
  jkt bdg sby cibubur cibinong cikarang serpong bintaro ciputat cileungsi cikampek serang cilegon sukabumi cianjur
  garut tasikmalaya tasik ciamis majalengka sumedang subang purwakarta karawang indramayu lembang magelang salatiga
  pekalongan tegal klaten boyolali wonogiri karanganyar sragen sukoharjo kudus jepara rembang demak kendal brebes cilacap
  purwokerto banyumas purbalingga kebumen purworejo wonosobo temanggung purwodadi grobogan pemalang wonosari kulonprogo
  gunungkidul mojokerto pasuruan probolinggo jember banyuwangi kediri blitar madiun lamongan tuban bojonegoro ngawi magetan
  ponorogo pacitan trenggalek tulungagung nganjuk jombang lumajang bondowoso situbondo bangkalan pamekasan sumenep
  gianyar tabanan singaraja mataram kupang binjai pematangsiantar bukittinggi payakumbuh dumai batusangkar lhokseumawe
  prabumulih lubuklinggau pangkalpinang tanjungpinang singkawang palangkaraya banjarbaru tarakan bontang parepare kendari
  mamuju ternate jayapura merauke`);
export const PROVINCES = words(`
  jabar jateng jatim jabodetabek banten diy aceh sumut sumbar sumsel riau kepri jambi bengkulu babel kalbar kalteng kalsel
  kaltim kaltara sulsel sulut sulteng sultra sulbar gorontalo maluku ntb ntt papua`);
export const ISLANDS = words("jawa sumatera sumatra kalimantan sulawesi"); // only with a side: "Jawa Barat"
export const SIDES = words("barat timur tengah utara selatan tenggara pusat");
export const AROUND_A_PLACE = words(`
  kota kab kabupaten prov provinsi propinsi daerah istimewa khusus ibukota dki kepulauan nusa indonesia di dari area wilayah`);
export const PEOPLE = words(`
  kak kaka kakak ka kk bang abang bng bu ibu bun bunda pak bapak bpk mba mbak mbk mas sis sist gan bro om tante neng min mimin admin`);
export const PRONOUNS = words("saya sy aku ak gw gue kamu kita kami dia mereka");

export const GOLD_OR_SCREEN = words("emas gold karat kadar tv layar monitor led kamera cctv video");

// "kue2", "masing2": a 2 that doubles the word, not a quantity.
export const DOUBLED = words(`
  masing2 sama2 macam2 macem2 hati2 kira2 buru2 bareng2 pagi2 malam2 anak2 ibu2 bapak2 teman2 temen2 satu2 tiba2 onde2 gado2 oleh2 agar2 ote2`);

export const PER_ONE = words("masing masing-masing masing2 satuan satuannya each ea");
export const FOR_ALL = words("total totalnya semua semuanya jadi jadinya jumlah jumlahnya dapat dapet dpt");
export const TOTAL_WORDS = words("total totalnya jumlah jumlahnya jadi jadinya semua semuanya subtotal grand belanja belanjaan sisa sisanya");

export const SHIPPING = /(?:(?:gratis|free|bebas|tanpa)\s+)?(?:ongkirnya|ongkir|onkir|ongkos(?:\s+(?:kirim|antar|kurir)(?:nya)?)?|(?:biaya|biaya\s+jasa)\s+(?:kirim|antar|pengiriman|kurir)(?:nya)?)/;
export const DISCOUNT = /(?:cashback|korting|diskon(?:nya)?|discount|disc|potongan(?:nya)?|voucher)/;
export const DEPOSIT = /(?:dp(?:nya)?|uang\s+muka|down\s+payment|panjar)/;
export const FREE = /(?:gratis|free|tanpa|bebas|g(?:a|ak)\s+pak[ae]i?|nggak\s+pak[ae]i?|berapa|brp)/;
export const ALREADY_IN = /(?:termasuk|include|incl|trmsk|(?:udah|sudah|sdh|udh)\s+(?:sama|sm|dengan|dgn|plus))/;
