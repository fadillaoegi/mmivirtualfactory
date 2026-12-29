import { tr as trShared, type L, type Lang } from "@mmivf/shared";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

/** UI chrome strings. Shared content (stations, floors, NPCs) carries its own translations. */
const STRINGS = {
  // splash / app
  loading: { id: "Memuat MMI Avatar…", en: "Loading MMI Avatar…" },
  serverSilent: { id: "Server belum menjawab. Coba lagi sebentar.", en: "The server did not answer. Try again in a moment." },
  retry: { id: "Coba lagi", en: "Try again" },
  openingDoors: { id: "Membuka pintu pabrik…", en: "Opening the factory doors…" },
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
