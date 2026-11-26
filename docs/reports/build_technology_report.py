"""Generate the stakeholder technology report; no application changes."""
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak,
    Flowable, KeepTogether,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "output/pdf/MMI-Laporan-Kebutuhan-Teknologi.pdf"
OUT.parent.mkdir(parents=True, exist_ok=True)
GREEN = colors.HexColor("#435C10")
PALE = colors.HexColor("#F0F4E8")
INK = colors.HexColor("#17211C")
MUTED = colors.HexColor("#59645D")
RULE = colors.HexColor("#DEE4DC")
WIDTH = A4[0] - 88

styles = {
    "body": ParagraphStyle("Body", fontName="Helvetica", fontSize=9.5,
        leading=14, textColor=INK, spaceAfter=8),
    "small": ParagraphStyle("Small", fontName="Helvetica", fontSize=8,
        leading=11.5, textColor=MUTED, spaceAfter=6),
    "title": ParagraphStyle("Title", fontName="Helvetica-Bold", fontSize=25,
        leading=29, textColor=colors.black, spaceAfter=12),
    "h1": ParagraphStyle("H1", fontName="Helvetica-Bold", fontSize=18,
        leading=22, textColor=colors.black, spaceAfter=12),
    "h2": ParagraphStyle("H2", fontName="Helvetica-Bold", fontSize=11,
        leading=15, textColor=colors.black, spaceBefore=10, spaceAfter=6),
    "cell": ParagraphStyle("Cell", fontName="Helvetica", fontSize=8.4,
        leading=11.5, textColor=INK),
    "head": ParagraphStyle("Head", fontName="Helvetica-Bold", fontSize=8.3,
        leading=11, textColor=colors.white),
    "source": ParagraphStyle("Source", fontName="Helvetica", fontSize=8,
        leading=11.5, textColor=INK, spaceAfter=5),
}

def p(text, kind="body"):
    return Paragraph(text, styles[kind])

def h(text):
    return p(text, "h2")

def table(headers, rows, widths, total=False):
    data = [[p(escape(str(v)), "head") for v in headers]]
    data.extend([[p(str(v), "cell") for v in row] for row in rows])
    t = Table(data, colWidths=widths, hAlign="LEFT", repeatRows=1)
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), GREEN),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F6F8F4")]),
        ("LINEBELOW", (0, 0), (-1, -1), .4, RULE),
    ]
    if total:
        commands += [("BACKGROUND", (0, len(data)-1), (-1, len(data)-1), PALE)]
    t.setStyle(TableStyle(commands))
    return t

def box(title, text):
    t = Table([[p(f"<b>{title}</b><br/>{text}")]], colWidths=[WIDTH])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0,0), (-1,-1), PALE),
        ("BOX", (0,0), (-1,-1), .5, RULE),
        ("LEFTPADDING", (0,0), (-1,-1), 13),
        ("RIGHTPADDING", (0,0), (-1,-1), 13),
        ("TOPPADDING", (0,0), (-1,-1), 10),
        ("BOTTOMPADDING", (0,0), (-1,-1), 4),
    ]))
    return t

class Architecture(Flowable):
    def __init__(self):
        super().__init__()
        self.width, self.height = WIDTH, 106

    def draw(self):
        c = self.canv
        def rect(x,y,w,title,sub):
            c.setFillColor(PALE)
            c.setStrokeColor(RULE)
            c.roundRect(x,y,w,40,5,fill=1,stroke=1)
            c.setFillColor(INK)
            c.setFont("Helvetica-Bold",8.5)
            c.drawCentredString(x+w/2,y+24,title)
            c.setFont("Helvetica",7.5)
            c.drawCentredString(x+w/2,y+10,sub)
        def arrow(x1,y1,x2,y2):
            c.setStrokeColor(GREEN)
            c.setLineWidth(1)
            c.line(x1,y1,x2,y2)
            c.line(x2,y2,x2-4,y2+3)
            c.line(x2,y2,x2-4,y2-3)
        rect(0,62,144,"Browser pengunjung","3D, kamera, mikrofon")
        rect(184,62,144,"Server aplikasi","HTTPS + WSS, Node.js")
        rect(368,62,139,"PostgreSQL","Profil dan sesi tamu")
        arrow(144,82,184,82)
        arrow(328,82,368,82)
        rect(0,5,144,"Browser peserta A","WebRTC langsung / relay")
        rect(184,5,144,"Relay TURN","coturn pada VPS terpisah")
        rect(368,5,139,"Browser peserta B","WebRTC langsung / relay")
        arrow(144,25,184,25)
        arrow(328,25,368,25)

story = []
story += [p("MMI VIRTUAL FACTORY", "small"),
    p("Laporan Kebutuhan<br/>Teknologi", "title"),
    p("Prototipe dan launch awal | 24 November 2026", "small"),
    box("Anggaran teknologi launch awal", "Siapkan <b>Rp1.000.000 per bulan</b> untuk konfigurasi awal, atau <b>Rp1.500.000 per bulan</b> dengan server aplikasi lebih besar. Domain baru sekitar <b>Rp201.000 per tahun</b> jika diperlukan."),
    Spacer(1,10),
    p("Laporan ini mencakup perangkat lunak, infrastruktur, layanan langganan, dan kebutuhan operasional teknologi. Biaya pengerjaan, desain, deployment oleh tenaga ahli, serta jasa pemeliharaan tidak dimasukkan."),
    h("1. Cakupan layanan"),
    p("Aplikasi web 3D empat lantai dengan avatar, pergerakan dan chat realtime, sesi tamu, serta meeting per meja: suara, kamera, berbagi layar, audio tab dan presentasi PDF. Akses melalui browser desktop atau perangkat seluler yang kompatibel."),
    h("2. Teknologi aplikasi yang sudah digunakan"),
    table(["Komponen", "Teknologi dan fungsi", "Lisensi/langganan"], [
        ["Antarmuka", "React 19 + TypeScript; UI dan profil avatar.", "Tanpa langganan"],
        ["Dunia 3D", "Three.js + React Three Fiber + drei; rendering di browser.", "Tanpa langganan"],
        ["Backend", "Node.js 24 + Fastify; API dan validasi sesi.", "Tanpa langganan"],
        ["Realtime", "WebSocket (ws); avatar, chat dan signaling meeting.", "Tanpa langganan"],
        ["Database", "PostgreSQL 18; profil dan sesi tamu.", "Tanpa langganan"],
        ["Meeting", "WebRTC + PDF.js; media peserta dan slide PDF.", "Tanpa paket Zoom"],
        ["Build & lokal", "Vite, pnpm 11, Docker Engine/Compose di Linux.", "Tanpa langganan server"],
    ], [86,286,135]),
    Spacer(1,9),
    p("Asumsi perencanaan: 20-50 pengunjung bersamaan dan 3-4 peserta per meja. Jumlah pengunjung tersebut adalah target uji beban, bukan kapasitas yang telah dibuktikan. Laporan ini tidak mencakup konferensi besar atau rekaman meeting.", "small"),
    PageBreak(),
]

story += [p("Infrastruktur yang dibutuhkan", "h1"),
    p("Gunakan satu server aplikasi yang terus aktif, database pada server yang sama untuk tahap awal, dan satu relay meeting terpisah. Aset frontend dapat dilayani backend yang sama; belum memerlukan hosting frontend berbayar tambahan."),
    Architecture(), Spacer(1,9),
    p("Alur atas adalah layanan aplikasi. Alur bawah menunjukkan koneksi media saat memerlukan relay; media dapat terhubung langsung antar-browser jika jaringan memungkinkan.", "small"),
    table(["Kebutuhan", "Rekomendasi awal", "Keterangan"], [
        ["Server aplikasi", "Linux; 2 vCPU, RAM 4 GiB, SSD 80 GiB.", "Pilihan awal US$24/bulan [1]. Node.js, aset web dan PostgreSQL."],
        ["Opsi kapasitas lebih besar", "4 vCPU, RAM 8 GiB, SSD 160 GiB.", "US$48/bulan [1]. Dipilih berdasarkan hasil pengujian."],
        ["Relay TURN", "coturn; VPS 1 vCPU, RAM 2 GiB, SSD 50 GiB.", "US$12/bulan [1]. Kredensial sementara didukung kode saat ini."],
        ["Domain & HTTPS", "Subdomain MMI atau domain baru; TLS otomatis.", "DNS/CDN gratis [5]; sertifikat Let's Encrypt gratis [6]."],
        ["Backup", "Backup VPS harian + ekspor database ke penyimpanan terpisah.", "Backup VPS berbayar [2]; backup database harus diuji pemulihannya."],
        ["Pemantauan", "Health check, log berotasi, alert gangguan dan penggunaan disk/RAM.", "Dapat memakai alat gratis; konfigurasi dan uji alert diperlukan."],
    ], [100,193,214]),
    h("Persyaratan teknis sebelum tersedia untuk publik"),
    p("Akses aplikasi memakai HTTPS/WSS pada port 443 melalui reverse proxy seperti Caddy atau Nginx. Database tidak diekspos ke internet. TURN memakai alamat DNS langsung, dengan port UDP/TCP/TLS dan rentang relay yang diizinkan firewall; proxy web biasa tidak meneruskan trafik TURN."),
    p("Server aplikasi saat ini menyimpan presence, chat aktif, dan presentasi dalam memori. Restart akan memutus sesi realtime dan menghapus PDF sementara. Menambah beberapa server aplikasi membutuhkan perubahan pengelolaan state; kapasitas tidak cukup ditambah dengan load balancer saja."),
    p("Dunia 3D dirender pada GPU perangkat pengunjung, sehingga arsitektur saat ini tidak membutuhkan server GPU. Meeting antarjaringan harus diuji menggunakan TURN; kualitasnya tetap dipengaruhi koneksi peserta.", "small"),
    PageBreak(),
]

def rp(value):
    return "Rp" + f"{value:,}".replace(",", ".")

FX = 17000
DOMAIN = round(11.81 * FX)
base = [24 * FX, 12 * FX, round(24 * .3 * FX), 50000]
larger = [48 * FX, 12 * FX, round(48 * .3 * FX), 50000]
assert sum(base) == 784400 and sum(larger) == 1314800 and DOMAIN == 200770
story += [p("Langganan dan anggaran teknologi", "h1"),
    p("Harga diperiksa 24 November 2026. Konversi menggunakan asumsi anggaran <b>US$1 = Rp17.000</b>, bukan kurs transaksi. Nominal belum termasuk pajak, biaya pembayaran, atau pemakaian di atas kuota."),
    table(["Layanan per bulan", "Launch awal", "Server lebih besar"], [
        ["VPS aplikasi + database [1]", f"US$24 / {rp(base[0])}", f"US$48 / {rp(larger[0])}"],
        ["VPS coturn terpisah [1]", f"US$12 / {rp(base[1])}", f"US$12 / {rp(larger[1])}"],
        ["Backup harian VPS aplikasi, 30% [2]", f"US$7,20 / {rp(base[2])}", f"US$14,40 / {rp(larger[2])}"],
        ["Cadangan biaya penyimpanan backup", rp(50000), rp(50000)],
        ["DNS/CDN, HTTPS, monitoring dasar", "Rp0 biaya layanan", "Rp0 biaya layanan"],
        ["<b>Total estimasi bulanan</b>", f"<b>{rp(sum(base))}</b>", f"<b>{rp(sum(larger))}</b>"],
    ], [231,138,138], total=True),
    Spacer(1,8),
    p("Domain .com nonpremium: US$11,81 atau Rp200.770/tahun [3], dibayar tahunan. Jika memakai subdomain dari domain perusahaan yang sudah tersedia, biaya registrasi domain tambahan dapat Rp0. Ketersediaan nama domain belum diperiksa.", "small"),
    p("Rp50.000 adalah alokasi cadangan penyimpanan, bukan harga paket vendor. Cloudflare R2 Standard memiliki jatah gratis 10 GB-month; di atasnya US$0,015/GB-month, dengan biaya operasi sesuai pemakaian [4]. Biaya aktual bisa lebih rendah jika masih dalam jatah gratis.", "small"),
    table(["Anggaran 12 bulan", "Launch awal", "Server lebih besar"], [
        ["Estimasi layanan + satu domain baru", rp(sum(base)*12+DOMAIN), rp(sum(larger)*12+DOMAIN)],
        ["<b>Anggaran yang disarankan</b>", "<b>Rp12.201.000/tahun</b>", "<b>Rp18.201.000/tahun</b>"],
    ], [231,138,138], total=True),
    Spacer(1,7),
    p("Anggaran yang disarankan = Rp1 juta atau Rp1,5 juta per bulan, ditambah domain dibulatkan Rp201.000 per tahun. Selisih terhadap estimasi layanan merupakan cadangan pemakaian dan perubahan kurs; tidak memasukkan jasa tenaga kerja.", "small"),
    h("Anggaran teknologi saat prototipe"),
    p("<b>Demo lokal:</b> Rp0 langganan hosting tambahan, dengan komputer dan internet yang sudah tersedia. <b>Demo online terbatas:</b> VPS US$12-24 atau Rp204.000-408.000/bulan sebagai anggaran server saja. Jika demo menguji meeting antarjaringan, tambahkan TURN; backup dan domain mengikuti kebutuhan. Kebutuhan sumber daya tetap harus diuji."),
    p("Pilihan VPS aplikasi awal mencantumkan transfer 4.000 GiB dan relay 2.000 GiB per bulan [1]. Biaya bandwidth tambahan mengikuti ketentuan penyedia dan trafik aktual, khususnya durasi video dan jumlah koneksi yang melewati TURN.", "small"),
    PageBreak(),
]

story += [p("Kesiapan launch dan keputusan layanan", "h1"),
    h("Layanan yang perlu disiapkan"),
    p("1. Akun cloud untuk VPS aplikasi, VPS TURN dan backup harian.<br/>2. Akses DNS domain perusahaan atau pembelian domain baru.<br/>3. Akun penyimpanan backup terpisah dengan akses terbatas.<br/>4. Alamat penerima alert layanan dan batas/peringatan tagihan."),
    h("Layanan tambahan sesuai kebutuhan berikutnya"),
    p("Database terkelola jika dibutuhkan isolasi dan pengelolaan otomatis; layanan monitoring berbayar jika butuh histori/alert lebih lengkap; SFU jika jumlah peserta meeting diperbesar; object storage tambahan jika PDF atau rekaman harus disimpan permanen. Semua opsi ini berada di luar total dasar."),
    p("Paket Zoom, API AI, server GPU, dan hosting frontend terpisah belum menjadi kebutuhan fitur sekarang. Langganan alat bantu developer tidak diperlukan oleh pengunjung untuk memakai aplikasi."),
    h("Verifikasi teknologi sebelum launch"),
    p("Uji beban bertahap hingga target pengunjung; uji dua jaringan internet berbeda dengan TURN; uji kamera, mikrofon dan screen share pada browser sasaran; uji perangkat Android/iPhone nyata; uji restart dan pemulihan database; serta pastikan HTTPS, alert dan pembatasan akses bekerja. Hasil pengujian menentukan spesifikasi final."),
    p("Browser harus mendukung WebGL dan WebRTC. Kamera/mikrofon membutuhkan izin pengguna; screen share paling sesuai diuji di browser desktop. Headset disarankan untuk mengurangi gema. Kualitas grafis adaptif sudah tersedia, tetapi dukungan seluruh model perangkat belum dapat dijamin.", "small"),
    h("Sumber harga dan dasar teknis"),
]
sources = [
    ("[1] DigitalOcean - Basic Droplets", "https://www.digitalocean.com/pricing/droplets"),
    ("[2] DigitalOcean - Backups Pricing", "https://docs.digitalocean.com/products/backups/details/pricing/"),
    ("[3] Porkbun - Domain Name Pricing (.com)", "https://porkbun.com/products/domains"),
    ("[4] Cloudflare - R2 Pricing", "https://developers.cloudflare.com/r2/pricing/"),
    ("[5] Cloudflare - Free Plan", "https://www.cloudflare.com/plans/free/"),
    ("[6] Let's Encrypt - About", "https://letsencrypt.org/about/"),
]
for label, url in sources:
    story.append(p(f'<b>{escape(label)}</b><br/><link href="{url}" color="#435C10">{url}</link>', "source"))
story += [Spacer(1,3), p("Dasar teknis internal: README.md; manifest paket web/server; konfigurasi server; modul TURN, WebRTC, realtime hub dan definisi meja. Infrastruktur produksi yang direkomendasikan belum dibeli atau dideploy. Tidak ada perubahan aplikasi maupun restart server dalam penyusunan laporan ini.", "small")]

def page_chrome(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(44, A4[1]-30, "MMI VIRTUAL FACTORY  /  KEBUTUHAN TEKNOLOGI")
    canvas.setStrokeColor(RULE)
    canvas.line(44, 39, A4[0]-44, 39)
    canvas.drawString(44, 26, "24 November 2026 | Infrastruktur dan layanan")
    canvas.drawRightString(A4[0]-44, 26, f"{doc.page} / 4")
    canvas.restoreState()

doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=44, rightMargin=44,
    topMargin=52, bottomMargin=51, title="MMI Virtual Factory - Laporan Kebutuhan Teknologi",
    author="MMI Virtual Factory", subject="Kebutuhan teknologi dan langganan prototipe / launch")
doc.build(story, onFirstPage=page_chrome, onLaterPages=page_chrome)
print(OUT)
print(f"Monthly totals: {sum(base)}, {sum(larger)}; annual totals including domain: {sum(base)*12+DOMAIN}, {sum(larger)*12+DOMAIN}")
