import { tr as trShared, type L, type Lang } from "@mmivf/shared";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

/** UI chrome strings. Shared content (stations, floors, NPCs) carries its own translations. */
const STRINGS = {
  // splash / app
  loading: { id: "Memuat MMI Avatar…", en: "Loading MMI Avatar…" },
  serverSilent: { id: "Server belum menjawab. Coba lagi sebentar.", en: "The server did not answer. Try again in a moment." },
  retry: { id: "Coba lagi", en: "Try again" },
  openingDoors: { id: "Membuka pintu pabrik…", en: "Opening the factory doors…" },
  goingTo: { id: "Menuju {floor}…", en: "Going to {floor}…" },
  loadingPerson: { id: "Menyiapkan karakter…", en: "Getting the character ready…" },
  loadingSlides: { id: "Memuat slide…", en: "Loading slides…" },
  reconnecting: { id: "Menyambung ulang…", en: "Reconnecting…" },
  // creator
  checkinTitle: { id: "Check-in pengunjung", en: "Visitor check-in" },
  editTitle: { id: "Ubah profil", en: "Edit profile" },
  name: { id: "Nama", en: "Name" },
  namePlaceholder: { id: "Nama kamu", en: "Your name" },
  gender: { id: "Gender", en: "Gender" },
  skin: { id: "Warna kulit", en: "Skin tone" },
  hair: { id: "Rambut", en: "Hair" },
  outfit: { id: "Pakaian", en: "Outfit" },
  accessory: { id: "Aksesori", en: "Accessory" },
  mainColor: { id: "Warna utama", en: "Main color" },
  random: { id: "Acak", en: "Surprise me" },
  pickPerson: { id: "Pilih karakter", en: "Choose your character" },
  cancel: { id: "Batal", en: "Cancel" },
  saving: { id: "Menyimpan…", en: "Saving…" },
  enter: { id: "Masuk ke pabrik", en: "Enter the factory" },
  save: { id: "Simpan", en: "Save" },
  // hud
  floorWord: { id: "Lantai", en: "Floor" },
  rooftop: { id: "Rooftop", en: "Rooftop" },
  visitorsHere: { id: "pengunjung di sini", en: "visitors here" },
  hintWalk: { id: "jalan", en: "walk" },
  hintRun: { id: "lari", en: "run" },
  hintInteract: { id: "interaksi", en: "interact" },
  hintChat: { id: "chat", en: "chat" },
  hintPress: { id: "Tekan", en: "Press" },
  // elevator
  lift: { id: "Lift", en: "Elevator" },
  rideLift: { id: "Naik lift", en: "Ride the lift" },
  youAreHere: { id: "Kamu di sini", en: "You are here" },
  visitorsOnFloor: { id: "Pengunjung di lantai ini", en: "Visitors on this floor" },
  close: { id: "Tutup", en: "Close" },
  // chat
  floorChat: { id: "Chat lantai", en: "Floor chat" },
  openChat: { id: "Buka chat", en: "Open chat" },
  closeChat: { id: "Tutup chat", en: "Close chat" },
  chatEmpty: { id: "Belum ada pesan. Sapa pengunjung lain!", en: "No messages yet. Say hi to the other visitors!" },
  chatPlaceholder: { id: "Tulis pesan… (Enter)", en: "Type a message… (Enter)" },
  send: { id: "Kirim", en: "Send" },
  message: { id: "Pesan", en: "Message" },
  arrived: { id: "datang", en: "arrived" },
  left: { id: "pergi", en: "left" },
  // owner's room, visitors & staff, contact
  ownerRoom: { id: "Ruang Meeting Owner", en: "Owner's Meeting Room" },
  enterPin: { id: "Buka dengan PIN", en: "Open with a PIN" },
  ownerPinHint: { id: "Ruangan ini khusus owner dan tamunya. Masukkan PIN untuk masuk.", en: "This room is for the owner and invited guests. Enter the PIN to go in." },
  pin: { id: "PIN", en: "PIN" },
  open: { id: "Buka", en: "Open" },
  visitors: { id: "Pengunjung", en: "Visitors" },
  staffMode: { id: "Mode pengelola", en: "Staff mode" },
  staffSignIn: { id: "Masuk sebagai pengelola", en: "Sign in as staff" },
  staffPinHint: { id: "Khusus pengelola MMI.", en: "For MMI staff only." },
  staffHint: { id: "Bisukan: tidak bisa chat selama 24 jam dan pesannya dihapus. Keluarkan: kunjungan berakhir dan tidak bisa masuk selama 24 jam.", en: "Mute: no chat for 24 hours and their messages are deleted. Remove: ends the visit and keeps them out for 24 hours." },
  mute: { id: "Bisukan", en: "Mute" },
  unmute: { id: "Bunyikan", en: "Unmute" },
  remove: { id: "Keluarkan", en: "Remove" },
  removeSure: { id: "Yakin?", en: "Sure?" },
  staffTag: { id: "pengelola", en: "staff" },
  removedTitle: { id: "Kunjungan Anda diakhiri oleh pengelola.", en: "Staff ended your visit." },
  removedHint: { id: "Anda belum bisa masuk lagi untuk sementara.", en: "You can't come back in for a while." },
  whatsapp: { id: "WhatsApp", en: "WhatsApp" },
  askWhatsapp: { id: "Tanya lewat WhatsApp", en: "Ask on WhatsApp" },
  // guided tour
  visitHow: { id: "Mau berkeliling bagaimana?", en: "How would you like to visit?" },
  visitGuide: { id: "Dengan pemandu", en: "With a guide" },
  visitGuideOn: { id: "Lanjut dengan pemandu", en: "Continue with the guide" },
  visitGuideHint: { id: "Karakter Anda berjalan otomatis mengikuti pemandu ke {stops} titik, sekitar {minutes} menit dari lobby.", en: "Your character follows the guide to {stops} stops by itself, about {minutes} minutes from the lobby." },
  visitAlone: { id: "Jelajah sendiri", en: "Explore on my own" },
  visitAloneHint: { id: "Jalan bebas ke mana saja. Pemandu bisa dipanggil kapan pun lewat tombol 🧭.", en: "Walk wherever you like. Call the guide any time with the 🧭 button." },
  tourTo: { id: "{guide} mengantar ke", en: "{guide} is taking you to" },
  tourLift: { id: "{guide} mengantar ke lift, lalu ke", en: "{guide} is taking you to the lift, then to" },
  tourReception: { id: "meja resepsionis", en: "the reception desk" },
  tourPaused: { id: "Tur dijeda. Berikutnya:", en: "Tour paused. Next:" },
  tourResume: { id: "Lanjutkan", en: "Resume" },
  tourNext: { id: "Lanjut", en: "Next" },
  tourFinish: { id: "Selesai", en: "Finish" },
  tourEnd: { id: "Akhiri tur", en: "End tour" },
  tourDone: { id: "Tur selesai", en: "Tour finished" },
  tourDoneHint: { id: "Terima kasih sudah berkeliling! Silakan lanjut melihat-lihat, atau tanyakan langsung ke tim MMI.", en: "Thanks for coming along! Keep looking around, or ask the MMI team directly." },
  // privacy
  privacyShort: { id: "Nama dan karakter Anda disimpan untuk kunjungan ini, lalu dihapus setelah {days} hari tidak berkunjung.", en: "Your name and character are kept for your visits and deleted {days} days after the last one." },
  privacyMore: { id: "Selengkapnya", en: "Details" },
  privacyTitle: { id: "Data Anda", en: "Your data" },
  privacyProfile: { id: "Yang disimpan: nama yang Anda ketik, pilihan karakter, serta waktu check-in dan kunjungan terakhir. Nama Anda terlihat oleh pengunjung lain. Anda boleh memakai nama panggilan.", en: "We keep the name you type, your character, and the times of your check-in and last visit. Other visitors can see your name. A nickname is fine." },
  privacyChat: { id: "Chat lantai: pesan terakhir disimpan sementara di server supaya terlihat oleh yang baru datang, dan hilang saat server dimulai ulang.", en: "Floor chat: the latest messages are held for people who arrive later and disappear when the server restarts." },
  privacyMeeting: { id: "Meeting: suara, video, dan layar dikirim antar peserta dan tidak direkam oleh aplikasi ini. Kamera dan mikrofon hanya menyala kalau Anda menyalakannya. Peserta semeja dan layanan penghubung meeting dapat mengetahui alamat internet Anda.", en: "Meetings: sound, video and screens go between participants and are not recorded by this app. Your camera and microphone only turn on when you switch them on. People at your table and the service that connects the call can learn your internet address." },
  privacyIp: { id: "Alamat internet Anda dicatat di log server untuk keamanan.", en: "Your internet address is written to the server log for security." },
  privacyCookie: { id: "Satu cookie dipakai untuk mengenali Anda saat kembali. Tidak ada cookie iklan atau pelacak.", en: "One cookie recognises you when you come back. There are no advertising or tracking cookies." },
  privacyDelete: { id: "Data profil dihapus otomatis setelah {days} hari tidak berkunjung, atau kapan saja lewat 👤 → Hapus data saya.", en: "Your profile is deleted {days} days after your last visit, or any time via 👤 → Delete my data." },
  deleteMyData: { id: "Hapus data saya", en: "Delete my data" },
  deleteSure: { id: "Yakin? Profil Anda dihapus dan kunjungan berakhir.", en: "Sure? This deletes your profile and ends your visit." },
  deleteFailed: { id: "Belum berhasil. Coba lagi.", en: "That didn't work. Try again." },
  // face scan
  face: { id: "Wajah", en: "Face" },
  scanStart: { id: "Scan wajah saya", en: "Scan my face" },
  scanAgain: { id: "Scan ulang", en: "Scan again" },
  scanRemove: { id: "Hapus wajah", en: "Remove my face" },
  scanWhy: { id: "Scan wajah dulu supaya avatar mirip Anda.", en: "Scan your face first so your avatar looks like you." },
  scanReady: { id: "Wajah Anda sudah terpasang. Pilih pakaian di bawah.", en: "Your face is on. Choose an outfit below." },
  scanWithout: { id: "Kamera tidak bisa dipakai, jadi Anda boleh masuk tanpa scan wajah.", en: "Your camera can't be used, so you can enter without a face scan." },
  scanMasked: { id: "Karakter ini memakai masker, jadi wajah Anda sebagian tertutup.", en: "This character wears a mask, so your face is partly covered." },
  scanTitle: { id: "Scan wajah", en: "Face scan" },
  scanIntro: { id: "Kamera akan mengikuti wajah Anda. Setelah bingkai menjadi lingkaran, gerakkan kepala perlahan memutar sampai semua garis hijau.", en: "The camera follows your face. Once the frame turns into a circle, move your head slowly around until every line is green." },
  scanTips: { id: "Lepas kacamata dan masker, dan cari cahaya yang rata dari depan.", en: "Take off glasses and masks, and find even light from the front." },
  scanPhotos: { id: "Foto diolah di perangkat Anda dan tidak dikirim. Yang disimpan hanya gambar dan bentuk wajah untuk avatar.", en: "The photos are processed on your device and not sent. Only the avatar's face picture and shape are stored." },
  scanKept: { id: "Pengunjung lain akan melihat wajah ini pada avatar Anda. Bisa dihapus kapan saja lewat 👤, dan terhapus otomatis setelah {days} hari tidak berkunjung.", en: "Other visitors will see this face on your avatar. Remove it any time via 👤; it is deleted {days} days after your last visit." },
  scanAgree: { id: "Setuju & mulai", en: "Agree & start" },
  scanRetry: { id: "Coba lagi", en: "Try again" },
  scanLoading: { id: "Menyiapkan kamera…", en: "Getting the camera ready…" },
  scanMaking: { id: "Membuat wajah avatar…", en: "Making your avatar's face…" },
  scanNone: { id: "Posisikan wajah di dalam bingkai", en: "Put your face inside the frame" },
  scanMany: { id: "Pastikan hanya satu orang di depan kamera", en: "Only one person in front of the camera, please" },
  scanCloser: { id: "Mendekat sedikit", en: "Move a little closer" },
  scanBack: { id: "Mundur sedikit", en: "Move back a little" },
  scanCentre: { id: "Geser wajah ke tengah", en: "Move your face to the middle" },
  scanDark: { id: "Terlalu gelap, cari tempat lebih terang", en: "Too dark, find a brighter spot" },
  scanBright: { id: "Terlalu terang, hindari cahaya langsung", en: "Too bright, avoid direct light" },
  scanStraight: { id: "Lihat lurus ke kamera", en: "Look straight at the camera" },
  scanEyes: { id: "Buka mata, tutup mulut", en: "Eyes open, mouth closed" },
  scanHold: { id: "Bagus, tahan sebentar", en: "Good, hold still" },
  scanLeft: { id: "Tengok pelan ke kiri Anda", en: "Slowly turn to your left" },
  scanRight: { id: "Tengok pelan ke kanan Anda", en: "Slowly turn to your right" },
  scanUp: { id: "Angkat dagu sedikit", en: "Lift your chin a little" },
  scanDown: { id: "Tundukkan kepala sedikit", en: "Lower your head a little" },
  scanCircle: { id: "Gerakkan kepala perlahan memutar mengikuti lingkaran", en: "Move your head slowly to complete the circle" },
  scanDone: { id: "Selesai! Wajah Anda siap", en: "Done! Your face is ready" },
  scanFrontOnly: { id: "Cukup sampai di sini", en: "That's enough" },
  scanDenied: { id: "Kamera belum diizinkan. Izinkan kamera di pengaturan browser lalu coba lagi.", en: "The camera is not allowed yet. Allow it in your browser's settings and try again." },
  scanNoCamera: { id: "Kamera tidak ditemukan atau sedang dipakai aplikasi lain.", en: "No camera was found, or another app is using it." },
  scanFailed: { id: "Scan belum berhasil. Periksa koneksi lalu coba lagi.", en: "The scan didn't work. Check your connection and try again." },
  privacyFace: { id: "Scan wajah: foto diolah di perangkat Anda dan tidak dikirim. Yang disimpan adalah gambar dan bentuk wajah untuk avatar, hanya terlihat oleh pengunjung yang sudah check-in, dan bisa dihapus lewat 👤 → Hapus wajah.", en: "Face scan: photos are processed on your device and not sent. The avatar's face picture and shape are stored, visible only to checked-in visitors, and can be removed via 👤 → Remove my face." },
  // 3D trouble
  no3dTitle: { id: "Perangkat ini belum bisa menampilkan pabrik 3D", en: "This device can't show the 3D factory yet" },
  no3dHint: { id: "Coba perbarui browser, aktifkan akselerasi perangkat keras (hardware acceleration) di pengaturannya, atau buka lewat HP atau komputer lain.", en: "Try updating your browser, turning on hardware acceleration in its settings, or using another phone or computer." },
  brokenTitle: { id: "Tampilan 3D berhenti", en: "The 3D view stopped" },
  brokenHint: { id: "Bisa karena koneksi terputus saat memuat atau memori perangkat penuh. Muat ulang untuk mencoba lagi.", en: "The connection may have dropped while loading, or the device ran out of memory. Reload to try again." },
  reload: { id: "Muat ulang", en: "Reload" },
  tryClassic: { id: "Coba tampilan ringan", en: "Try the light version" },
  // misc
  info: { id: "Info", en: "Info" },
  action: { id: "Aksi", en: "Action" },
  nothingHere: { id: "Tidak ada apa-apa", en: "Nothing here" },
  visitorsAria: { id: "Pengunjung di lantai ini", en: "Visitors on this floor" },
  sitMeeting: { id: "Duduk & ikut meeting", en: "Sit & join meeting" },
  seatOccupied: { id: "Kursi terisi", en: "Seat occupied" },
  tableMeeting: { id: "Meeting", en: "Meeting" },
  leaveMeeting: { id: "Berdiri / keluar", en: "Stand / leave" },
  expandMeeting: { id: "Perbesar meeting", en: "Expand meeting" },
  foldMeeting: { id: "Kecilkan meeting", en: "Fold meeting" },
  waitingParticipants: { id: "Menunggu peserta lain duduk di meja ini", en: "Waiting for others to sit at this table" },
  meetingConnected: { id: "Terhubung", en: "Connected" },
  meetingReady: { id: "Peserta sudah bergabung", en: "Participants have joined" },
  meetingConnecting: { id: "Menghubungkan peserta…", en: "Connecting participants…" },
  camera: { id: "Kamera", en: "Camera" },
  cameraOff: { id: "Kamera mati", en: "Camera off" },
  cameraConnecting: { id: "Menghubungkan kamera…", en: "Connecting camera…" },
  microphoneOn: { id: "Mikrofon aktif", en: "Microphone on" },
  microphoneOff: { id: "Mikrofon mati", en: "Microphone off" },
  you: { id: "Kamu", en: "You" },
  devicesOffOnJoin: { id: "Kamera dan mikrofon mati. Nyalakan saat siap.", en: "Camera and microphone are off. Turn them on when ready." },
  muteMic: { id: "Matikan mic", en: "Mute" },
  enableMic: { id: "Nyalakan mic", en: "Unmute" },
  disableCamera: { id: "Matikan kamera", en: "Camera off" },
  enableCamera: { id: "Nyalakan kamera", en: "Camera on" },
  screenShare: { id: "Bagikan layar", en: "Share screen" },
  stopSharing: { id: "Hentikan berbagi", en: "Stop sharing" },
  connectingScreen: { id: "Menghubungkan layar…", en: "Connecting screen…" },
  sound: { id: "Suara", en: "Sound" },
  openingDevice: { id: "Menunggu izin perangkat…", en: "Waiting for device permission…" },
  // presentations (ported from Ghostel)
  present: { id: "Presentasi", en: "Present" },
  askPresent: { id: "Minta presentasi", en: "Ask to present" },
  shareMyScreen: { id: "Bagikan layar saya", en: "Share my screen" },
  desktopOnly: { id: " (browser desktop)", en: " (desktop browsers)" },
  showPdf: { id: "Tampilkan slide PDF", en: "Show PDF slides" },
  startScreen: { id: "Mulai bagikan layar", en: "Share your screen" },
  choosePdf: { id: "Pilih PDF", en: "Choose PDF" },
  anotherPdf: { id: "PDF lain", en: "Another PDF" },
  uploading: { id: "Mengunggah…", en: "Uploading…" },
  stopPresenting: { id: "Hentikan presentasi", en: "Stop presenting" },
  choosePdfHint: { id: "Pilih file PDF untuk ditampilkan.", en: "Choose a PDF to show." },
  waitingSlides: { id: "Menunggu slide dari {name}…", en: "Waiting for {name}'s slides…" },
  waitingScreen: { id: "Menunggu layar dari {name}…", en: "Waiting for {name}'s screen…" },
  pressShare: { id: "Tekan “Mulai bagikan layar” untuk memulai.", en: "Press “Share your screen” to start." },
  slidesError: { id: "Slide tidak bisa dibuka.", en: "Could not open these slides." },
  slide: { id: "Slide", en: "Slide" },
  prevSlide: { id: "Slide sebelumnya", en: "Previous slide" },
  nextSlide: { id: "Slide berikutnya", en: "Next slide" },
  sharingSound: { id: "🔊 Suara ikut dibagikan", en: "🔊 Sharing sound" },
  noSoundPresenter: { id: "🔇 Tanpa suara. Untuk membagikan suara video, bagikan tab dan centang “Bagikan audio tab”.", en: "🔇 No sound. To share a video's sound, share a tab and tick “Share tab audio”." },
  noSound: { id: "🔇 tanpa suara", en: "🔇 no sound" },
  tapToHear: { id: "🔊 Ketuk untuk mendengar video", en: "🔊 Tap to hear the video" },
  mutePresentation: { id: "Matikan suara presentasi", en: "Mute presentation sound" },
  unmutePresentation: { id: "Nyalakan suara presentasi", en: "Unmute presentation sound" },
  presentationVolume: { id: "Volume presentasi", en: "Presentation volume" },
  wantsScreen: { id: "ingin membagikan layar.", en: "wants to share their screen." },
  wantsPdf: { id: "ingin menampilkan slide PDF.", en: "wants to show PDF slides." },
  allow: { id: "Izinkan", en: "Allow" },
  notNow: { id: "Nanti dulu", en: "Not now" },
  connectedCount: { id: "terhubung", en: "connected" },
  host: { id: "Host", en: "Host" },
  // Zoom-style full-screen meeting
  zmMute: { id: "Bisukan", en: "Mute" },
  zmUnmute: { id: "Nyalakan mic", en: "Unmute" },
  zmStartVideo: { id: "Mulai Video", en: "Start Video" },
  zmStopVideo: { id: "Hentikan Video", en: "Stop Video" },
  zmStarting: { id: "Membuka…", en: "Starting…" },
  participants: { id: "Peserta", en: "Participants" },
  chatTab: { id: "Chat", en: "Chat" },
  meetingChat: { id: "Chat meeting", en: "Meeting chat" },
  leave: { id: "Keluar", en: "Leave" },
  factoryTab: { id: "Pabrik", en: "Factory" },
  showFactory: { id: "Lihat pabrik", en: "Show the factory" },
  showMeeting: { id: "Kembali ke meeting", en: "Show meeting" },
  personOne: { id: "orang", en: "person" },
  personMany: { id: "orang", en: "people" },
  chatOnlyMembers: { id: "Pesan di sini hanya dilihat oleh peserta meeting ini.", en: "Messages here are only seen by the people in this meeting." },
  to: { id: "Ke:", en: "To:" },
  everyone: { id: "Semua", en: "Everyone" },
  toEveryone: { id: "ke Semua", en: "to Everyone" },
  me: { id: "Saya", en: "Me" },
  typeMessageHere: { id: "Tulis pesan di sini…", en: "Type message here…" },
  meetingMessage: { id: "Pesan meeting", en: "Meeting message" },
  sendMeetingMessage: { id: "Kirim pesan meeting", en: "Send meeting message" },
  closeParticipants: { id: "Tutup daftar peserta", en: "Close participants" },
  notConnectedYet: { id: "Belum terhubung. Coba lagi sebentar.", en: "Not connected yet. Try again in a moment." },
  unread: { id: "belum dibaca", en: "unread" },
  videoOn: { id: "video menyala", en: "video on" },
  videoOff: { id: "video mati", en: "video off" },
  slidesTooBig: { id: "Slide maksimal 10 MB.", en: "Slides can be at most 10 MB." },
  uploadFailed: { id: "Unggahan gagal. Periksa koneksi.", en: "Upload failed. Check your connection." },
} satisfies Record<string, L>;

export type StringKey = keyof typeof STRINGS;

const LANG_STORE = "mmivf-lang";

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORE);
    if (saved === "id" || saved === "en") return saved;
  } catch {
    // storage unavailable: fall through
  }
  return "id";
}

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** UI string by key. */
  t: (key: StringKey) => string;
  /** Resolve a bilingual value from shared content. */
  tr: (text: L | string) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORE, next);
    } catch {
      // per-viewer convenience only
    }
  }, []);
  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: (key) => STRINGS[key][lang], tr: (text) => trShared(text, lang) }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n outside I18nProvider");
  return ctx;
}

/** Small ID/EN toggle. */
export function LangSwitch({ className = "lang-switch" }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={className} role="group" aria-label="Language">
      {(["id", "en"] as const).map((lng) => (
        <button key={lng} type="button" className={lng === lang ? "lang-btn lang-btn--on" : "lang-btn"} aria-pressed={lng === lang} onClick={() => setLang(lng)}>
          {lng.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
