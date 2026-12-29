// Local copy bank. No runtime service, external request, or staff data leaves the server.
export const motivationMessages = [
  "Satu customer, satu kesempatan. Make every interaction count!",
  "Dengar dulu, pahami kebutuhan, baru berikan solusi terbaik.",
  "Setiap demo yang tulus bisa menjadi alasan customer percaya.",
  "Kerja sama tim hari ini menentukan hasil kita nanti.",
  "Fokus pada service yang baik, hasil akan mengikuti.",
  "Jangan sekadar jual produk; bantu customer menemukan pilihannya.",
  "Senyum pertama bisa mengubah seluruh pengalaman customer.",
  "Target besar dicapai dari langkah kecil yang konsisten.",
  "Bantu rekan di saat ramai; kita menang sebagai satu tim.",
  "Tetap tenang, ramah, dan akurat saat store penuh.",
  "Kepercayaan customer lebih berharga daripada transaksi sesaat.",
  "Berani mencoba, mau belajar, dan terus berkembang.",
  "Hari ini kesempatan baru untuk memberi yang terbaik.",
  "Kenali produk, jelaskan manfaat, dan buat customer nyaman.",
  "Berikan rekomendasi yang relevan, bukan sekadar tambahan.",
  "Satu pertanyaan yang tepat bisa membuka peluang baru.",
  "Jaga energi positif dari opening sampai closing.",
  "Rayakan progres, bukan hanya angka akhir.",
  "Buat pengalaman belanja yang ingin customer ulangi.",
  "Setiap tantangan adalah kesempatan untuk meningkatkan diri.",
  "Tetap fokus pada hal yang bisa kita kontrol.",
  "Satu follow-up yang baik bisa membuat perbedaan.",
  "Bekerja dengan detail adalah bentuk pelayanan.",
  "Pelajari sesuatu yang baru dari setiap interaksi.",
  "Bersikap jujur dan bantu customer mengambil keputusan.",
  "Kualitas pelayanan hari ini membangun reputasi besok.",
  "Setiap anggota tim punya kontribusi yang berharga.",
  "Tetap semangat, bahkan saat transaksi belum datang.",
  "Utamakan kebutuhan customer, bukan sekadar angka.",
  "Hasil yang baik dimulai dari persiapan yang baik.",
  "Jangan ragu meminta bantuan dan berbagi pengetahuan.",
  "Progres kecil yang konsisten tetaplah sebuah kemenangan.",
  "Sambut setiap customer dengan antusiasme yang sama.",
  "Make today count. Fokus, peduli, dan terus maju.",
  "Pengetahuan produk adalah modal untuk memberi solusi.",
  "Berikan perhatian penuh pada customer di depanmu.",
  "Jadikan setiap feedback sebagai kesempatan untuk belajar.",
  "Kita bisa lebih baik ketika saling mendukung.",
  "Jangan berhenti belajar setelah target tercapai.",
  "Mulai hari ini dengan niat baik dan tindakan nyata.",
  "Buat transaksi terasa mudah dan nyaman untuk customer.",
  "Kesabaran adalah bagian dari pelayanan yang istimewa.",
  "Konsisten dengan standar, bahkan saat store sedang sepi.",
  "Customer yang puas adalah hasil kerja tim yang solid.",
  "Percaya pada proses, jaga semangat, dan terus bergerak.",
  "Setiap kesempatan kecil layak diberi usaha terbaik.",
  "Tawarkan manfaat yang tepat dengan cara yang sederhana.",
  "Akhiri hari dengan bangga atas usaha yang sudah diberikan.",
] as const;

export function jakartaMotivationDate(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

// Store only the previous message index on the browser, not a staff identifier.
// Start at a random point, then advance through the bank on each successful login.
// No repetition within a full cycle, even for several logins on the same day.
export const LOGIN_MOTIVATION_COOKIE = "m238_login_motivation";
export const LOGIN_MOTIVATION_COOKIE_AGE = 365 * 24 * 60 * 60;
export function loginMotivation(previous?: string | null, now = new Date(), random = Math.random) {
  const count = motivationMessages.length;
  const previousIndex = typeof previous === "string" && /^\d+$/.test(previous) ? Number(previous) : -1;
  const index = Number.isSafeInteger(previousIndex) && previousIndex >= 0 && previousIndex < count
    ? (previousIndex + 1) % count
    : Math.min(count - 1, Math.max(0, Math.floor(random() * count)));
  return { index, day: jakartaMotivationDate(now), text: motivationMessages[index] };
}
