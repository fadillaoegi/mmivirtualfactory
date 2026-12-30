import { l, type L } from "./i18n";
import { LAB, LOBBY, PLANT, ROOF, elevatorDoor, type FloorNumber, type Vec2 } from "./layout";
import { seatZones } from "./tables";

/**
 * Info points: walk up and press E (or tap the action button) to open a card about that part of
 * the factory. Content is based on public information from mashmoshem.co.id; the 3D layout itself
 * is an illustration, not a floor plan of the real plant.
 */
export interface Station {
  id: string;
  floor: FloorNumber;
  /** Where the prompt zone is (in front of the object). */
  x: number;
  z: number;
  r: number;
  icon: string;
  title: L;
  body: L;
  points?: readonly L[];
}

export const PRODUCT_CATEGORIES = [
  { id: "skincare", name: "Skincare", icon: "🧴", color: "#f3c6c0", items: ["Serum", "Toner", "Moisturizer", "Sunscreen", "Facial wash"] },
  { id: "bodycare", name: "Body Care", icon: "🫧", color: "#cfe3c8", items: ["Body lotion", "Body scrub", "Body wash", "Body serum"] },
  { id: "hair", name: "Hair Treatment", icon: "💇", color: "#e8d6b0", items: ["Shampoo", "Conditioner", "Hair tonic", "Hair serum"] },
  { id: "fragrance", name: "Parfum", icon: "🌸", color: "#e3c9e8", items: ["Eau de parfum", "Body mist", "Roll-on"] },
  { id: "decorative", name: "Decorative", icon: "💄", color: "#f0b3b8", items: ["Lip cream", "Cushion", "Foundation", "Mascara", "Nail polish"] },
  { id: "baby", name: "Baby Care", icon: "🍼", color: "#cfe0f2", items: ["Baby lotion", "Baby oil", "Baby wash"] },
  { id: "men", name: "Men's Product", icon: "🧔", color: "#c9cdd6", items: ["Pomade", "Facial wash", "Hair styling"] },
  { id: "others", name: "Others Treatment", icon: "✨", color: "#f4e1b5", items: ["Deodorant spray", "Underarm cream"] },
] as const;

export const ROOF_PLANTS = [
  {
    id: "aloe",
    name: l("Lidah Buaya", "Aloe Vera"),
    icon: "🌵",
    color: "#7fb069",
    note: l("Dikenal sebagai bahan yang menenangkan dan melembapkan kulit.", "Known for soothing and moisturising the skin."),
  },
  {
    id: "centella",
    name: l("Centella Asiatica", "Centella Asiatica"),
    icon: "🌿",
    color: "#5f9e5a",
    note: l("Populer di produk skincare untuk membantu menenangkan kulit.", "Popular in skincare products to help calm the skin."),
  },
  {
    id: "rose",
    name: l("Mawar", "Rose"),
    icon: "🌹",
    color: "#d4577a",
    note: l("Sering dipakai untuk toner, face mist dan wewangian.", "Often used in toners, face mists and fragrances."),
  },
  {
    id: "lavender",
    name: l("Lavender", "Lavender"),
    icon: "💜",
    color: "#9a7fd1",
    note: l("Aromanya banyak dipakai pada body care dan parfum.", "Its scent is widely used in body care and perfume."),
  },
  {
    id: "greentea",
    name: l("Teh Hijau", "Green Tea"),
    icon: "🍵",
    color: "#86a83f",
    note: l("Bahan klasik untuk produk wajah dan body care.", "A classic ingredient for face and body care products."),
  },
] as const;

const front = (b: { minX: number; maxX: number; maxZ: number }, d = 1.2): Vec2 => ({ x: (b.minX + b.maxX) / 2, z: b.maxZ + d });

function lobbyStations(): Station[] {
  const products = LOBBY.productPoints.map((p, i): Station => {
    const c = PRODUCT_CATEGORIES[i] as (typeof PRODUCT_CATEGORIES)[number];
    return {
      id: `cat-${c.id}`,
      floor: 1,
      x: p.x,
      z: p.z,
      r: 1.15,
      icon: c.icon,
      title: l(c.name, c.name),
      body: l(
        `Contoh lini ${c.name} yang bisa dikembangkan lewat jasa maklon, dari formula hingga kemasan dengan merek Anda sendiri.`,
        `Examples of the ${c.name} line you can develop through contract manufacturing, from formula to packaging under your own brand.`,
      ),
      points: c.items.map((it) => l(it, it)),
    };
  });
  return [
    {
      id: "reception",
      floor: 1,
      ...front(LOBBY.reception),
      r: 2,
      icon: "🛎️",
      title: l("Selamat datang di PT Mash Moshem Indonesia", "Welcome to PT Mash Moshem Indonesia"),
      body: l(
        "One stop maklon kosmetik: riset & formulasi, konsultasi produk, desain kemasan dan logo, legalitas, produksi, hingga dukungan pemasaran digital. Beroperasi sejak 2011.",
        "A one-stop cosmetics contract manufacturer: R&D and formulation, product consulting, packaging and logo design, legal permits, production, and digital marketing support. Operating since 2011.",
      ),
      points: [
        l("Pabrik: Rejotangan, Tulungagung, Jawa Timur", "Plant: Rejotangan, Tulungagung, East Java"),
        l("Kantor marketing: Surabaya", "Marketing office: Surabaya"),
        l("Kantor cabang: Jakarta", "Branch office: Jakarta"),
      ],
    },
    {
      id: "best-seller",
      floor: 1,
      x: (LOBBY.bench.minX + LOBBY.bench.maxX) / 2,
      z: LOBBY.bench.maxZ + 1.3,
      r: 1.4,
      icon: "⭐",
      title: l("Sukses dalam 3 Bulan", "Success in 3 Months"),
      body: l(
        "Alur singkat dari ide sampai produk siap jual: konsultasi, pembuatan sampel, legalitas & kemasan, produksi, lalu promosi.",
        "The short path from idea to sellable product: consultation, sampling, legal & packaging, production, then promotion.",
      ),
      points: [l("Konsultasi gratis", "Free consultation"), l("Sampel ±1 bulan", "Sample in ±1 month"), l("Launching ±3 bulan", "Launch in ±3 months")],
    },
    ...products,
    {
      id: "certification",
      floor: 1,
      x: -12.55,
      z: -4.6,
      r: 1.6,
      icon: "🏅",
      title: l("Standar & Sertifikasi", "Standards & Certifications"),
      body: l(
        "Standar dan sertifikasi yang dicantumkan Mash Moshem untuk fasilitas dan produknya.",
        "The standards and certifications Mash Moshem lists for its facility and products.",
      ),
      points: [
        l("ISO 22716 (GMP kosmetik)", "ISO 22716 (cosmetics GMP)"),
        l("CPKB Grade A", "CPKB Grade A"),
        l("ISO 9001", "ISO 9001"),
        l("BPOM", "BPOM"),
        l("Halal", "Halal"),
        l("HSA Singapore", "HSA Singapore"),
        l("Vegan", "Vegan"),
      ],
    },
    {
      id: "process",
      floor: 1,
      x: 7.6,
      z: -6.0,
      r: 1.6,
      icon: "🗺️",
      title: l("Alur Maklon", "How Contract Manufacturing Works"),
      body: l("Empat langkah besar membangun brand kosmetik Anda bersama pabrik.", "Four big steps to building your cosmetics brand with the factory."),
      points: [
        l("1. Konsultasi & riset pasar", "1. Consultation & market research"),
        l("2. Formulasi & sampel", "2. Formulation & samples"),
        l("3. Legalitas, kemasan & produksi", "3. Legal, packaging & production"),
        l("4. Promosi & after-sales", "4. Promotion & after-sales"),
      ],
    },
  ];
}

const LAB_STATIONS: Station[] = [
  {
    id: "creative-services",
    floor: 2,
    x: 12.6,
    z: -6.5,
    r: 1.6,
    icon: "🎬",
    title: l("Layanan Kreatif After-Sales", "After-Sales Creative Services"),
    body: l(
      "Produk Anda siap — saatnya tampil. Tim kreatif membantu brand menonjol dan bertumbuh lewat konten visual.",
      "Your product is ready — let's make it seen. The creative team helps your brand stand out and grow with visual content.",
    ),
    points: [
      l("Brand visual design", "Brand visual design"),
      l("Beauty product video", "Beauty product video"),
      l("Conceptual photoshoot", "Conceptual photoshoot"),
      l("Visual content experience", "Visual content experience"),
    ],
  },
  {
    id: "formulation",
    floor: 2,
    ...front(LAB.benches[0], 1.1),
    r: 1.7,
    icon: "⚗️",
    title: l("Lab Formulasi", "Formulation Lab"),
    body: l(
      "Tempat tim R&D meracik formula eksklusif sesuai konsep, target pasar dan klaim produk Anda.",
      "Where the R&D team builds an exclusive formula around your concept, target market and product claims.",
    ),
    points: [l("Formula eksklusif", "Exclusive formulas"), l("Bahan aktif sesuai konsep", "Actives matched to the concept"), l("Privasi formula terjaga", "Formula privacy protected")],
  },
  {
    id: "samples",
    floor: 2,
    ...front(LAB.benches[1], 1.1),
    r: 1.7,
    icon: "🧪",
    title: l("Lab Sampel", "Sample Lab"),
    body: l(
      "Sampel dibuat dan direvisi bersama klien sampai tekstur, aroma dan hasilnya pas. Prosesnya sekitar satu bulan.",
      "Samples are made and revised with the client until the texture, scent and results are right. It takes about a month.",
    ),
  },
  {
    id: "stability",
    floor: 2,
    x: LAB.stability.maxX + 1.2,
    z: (LAB.stability.minZ + LAB.stability.maxZ) / 2,
    r: 1.8,
    icon: "🌡️",
    title: l("Uji Stabilitas", "Stability Testing"),
    body: l(
      "Ruang uji untuk melihat apakah formula tetap stabil dalam berbagai kondisi suhu dan waktu sebelum diproduksi massal.",
      "Test chambers that check whether a formula stays stable across temperatures and time before mass production.",
    ),
  },
  {
    id: "actives",
    floor: 2,
    x: LAB.hologram.x,
    z: LAB.hologram.z + 1.7,
    r: 1.3,
    icon: "🔬",
    title: l("Riset Bahan Aktif", "Active Ingredient Research"),
    body: l(
      "Tim R&D mengikuti tren bahan dan kebutuhan pasar agar produk Anda relevan dan punya nilai jual.",
      "The R&D team follows ingredient trends and market needs so your product stays relevant and sellable.",
    ),
  },
  {
    id: "market",
    floor: 2,
    ...front(LAB.designDesks[0], 1.1),
    r: 1.7,
    icon: "📊",
    title: l("Konsultasi Produk & Riset Pasar", "Product Consulting & Market Research"),
    body: l(
      "Bantu menentukan konsep produk, positioning dan target pasar sebelum formula dibuat.",
      "Helps you choose the product concept, positioning and target market before any formula is made.",
    ),
  },
  {
    id: "design",
    floor: 2,
    ...front(LAB.designDesks[1], 1.1),
    r: 1.7,
    icon: "🎨",
    title: l("Studio Desain Kemasan & Logo", "Packaging & Logo Design Studio"),
    body: l(
      "Desain logo, label dan kemasan dikerjakan satu atap supaya brand Anda tampil konsisten di rak maupun di marketplace.",
      "Logo, label and packaging design under one roof, so your brand looks consistent on shelves and marketplaces.",
    ),
  },
  {
    id: "consult",
    floor: 2,
    x: -2,
    z: 8.5,
    r: 2.2,
    icon: "🤝",
    title: l("Ruang Konsultasi", "Consultation Corner"),
    body: l(
      "Ngobrol santai tentang ide produk, budget dan target launching. Duduk di meja yang sama untuk meeting suara dan video.",
      "A relaxed spot to talk product ideas, budget and launch targets. Sit at the same table for a voice and video meeting.",
    ),
  },
  {
    id: "legal",
    floor: 2,
    ...front(LAB.legalDesk, 1.1),
    r: 1.7,
    icon: "📜",
    title: l("Legalitas & Sertifikasi", "Legal & Certification"),
    body: l(
      "Pengurusan legalitas produk dibantu tim: notifikasi BPOM, sertifikasi Halal, HKI/merek dagang, sampai HSA Singapore dan Vegan.",
      "The team handles product permits: BPOM notification, Halal certification, trademark/IP, up to HSA Singapore and Vegan.",
    ),
    points: [l("BPOM", "BPOM"), l("Halal", "Halal"), l("HKI / merek", "Trademark / IP"), l("HSA Singapore", "HSA Singapore"), l("Vegan", "Vegan")],
  },
];

const PLANT_STATIONS: Station[] = [
  {
    id: "mixing",
    floor: 3,
    x: -9,
    z: -4.8,
    r: 1.9,
    icon: "🌀",
    title: l("Mixing & Compounding", "Mixing & Compounding"),
    body: l(
      "Bahan baku ditimbang dan dicampur di tangki stainless steel sesuai formula yang sudah disetujui.",
      "Raw materials are weighed and mixed in stainless steel tanks following the approved formula.",
    ),
  },
  {
    id: "filling",
    floor: 3,
    x: -3,
    z: 1.9,
    r: 2.1,
    icon: "🧴",
    title: l("Filling & Capping Line", "Filling & Capping Line"),
    body: l(
      "Produk diisi ke botol, jar atau tube lalu ditutup di jalur produksi. Lihat botol-botol yang berjalan di conveyor!",
      "Product is filled into bottles, jars or tubes and capped on the line. Watch the bottles ride the conveyor!",
    ),
  },
  {
    id: "qc",
    floor: 3,
    ...front(PLANT.qcBench, 1.1),
    r: 1.7,
    icon: "✅",
    title: l("Quality Control", "Quality Control"),
    body: l(
      "Setiap batch diperiksa sebelum dikemas: tampilan, aroma, tekstur dan parameter mutu lainnya.",
      "Every batch is checked before packing: appearance, scent, texture and other quality parameters.",
    ),
  },
  {
    id: "packing",
    floor: 3,
    ...front(PLANT.packing, 1.2),
    r: 1.8,
    icon: "📦",
    title: l("Packaging & Labeling", "Packaging & Labeling"),
    body: l("Produk diberi label, dikemas dalam box dan disiapkan untuk dikirim ke brand owner.", "Products are labeled, boxed and prepared for shipping to the brand owner."),
  },
  {
    id: "warehouse",
    floor: 3,
    x: -4,
    z: 6.2,
    r: 2,
    icon: "🏭",
    title: l("Gudang & Distribusi", "Warehouse & Distribution"),
    body: l("Bahan baku dan produk jadi disimpan rapi sebelum dikirim.", "Raw materials and finished goods are stored neatly before shipping."),
  },
  {
    id: "gmp",
    floor: 3,
    x: -14.8,
    z: 3,
    r: 1.6,
    icon: "🛡️",
    title: l("Standar Produksi", "Production Standards"),
    body: l("Produksi mengacu pada standar cara pembuatan kosmetik yang baik.", "Production follows good cosmetics manufacturing practice standards."),
    points: [l("CPKB Grade A", "CPKB Grade A"), l("ISO 22716", "ISO 22716"), l("ISO 9001", "ISO 9001")],
  },
];

function roofStations(): Station[] {
  const plants = ROOF.planters.map((p, i): Station => {
    const plant = ROOF_PLANTS[i] as (typeof ROOF_PLANTS)[number];
    const west = p.minX <= -15;
    return {
      id: `plant-${plant.id}`,
      floor: 4,
      x: west ? p.maxX + 1.1 : (p.minX + p.maxX) / 2,
      z: west ? (p.minZ + p.maxZ) / 2 : p.maxZ + 1.1,
      r: 1.6,
      icon: plant.icon,
      title: plant.name,
      body: plant.note,
    };
  });
  return [
    ...plants,
    {
      id: "lounge",
      floor: 4,
      x: 8,
      z: 5,
      r: 2.3,
      icon: "☕",
      title: l("BeautyPreneur Lounge", "BeautyPreneur Lounge"),
      body: l(
        "Tempat santai untuk para BeautyPreneur. Duduk bersama di satu meja untuk ngobrol lewat suara, kamera dan berbagi layar.",
        "A hangout for BeautyPreneurs. Sit together at a table to talk using voice, camera and screen sharing.",
      ),
    },
    {
      id: "view",
      floor: 4,
      x: 0,
      z: 9.6,
      r: 2.4,
      icon: "🌇",
      title: l("Pemandangan Kota", "City View"),
      body: l(
        "Dari rooftop terlihat lampu kota di kejauhan. Terima kasih sudah berkunjung ke MMI Avatar!",
        "From the rooftop you can see the city lights in the distance. Thanks for visiting MMI Avatar!",
      ),
    },
  ];
}

export const STATIONS: readonly Station[] = [...lobbyStations(), ...LAB_STATIONS, ...PLANT_STATIONS, ...roofStations()];

export function stationsOn(floor: FloorNumber): Station[] {
  return STATIONS.filter((s) => s.floor === floor);
}

export function findStation(id: string): Station | undefined {
  return STATIONS.find((s) => s.id === id);
}

// ---------------------------------------------------------------- NPC guides
export interface NpcDef {
  floor: FloorNumber;
  name: string;
  role: L;
  lines: readonly L[];
}

export const NPCS: Record<FloorNumber, NpcDef> = {
  1: {
    floor: 1,
    name: "Rina",
    role: l("Resepsionis", "Receptionist"),
    lines: [
      l("Halo {name}, selamat datang di Mash Moshem! Jalan-jalan ke showroom dulu ya.", "Hi {name}, welcome to Mash Moshem! Have a look around the showroom."),
      l("Lift ada di sisi kanan belakang, naik ke lantai 2 untuk melihat lab R&D.", "The lift is at the back right; ride up to floor 2 to see the R&D lab."),
      l("Dekati pajangan produk dan tekan E untuk info tiap kategori.", "Walk up to a product display and press E for info on each category."),
    ],
  },
  2: {
    floor: 2,
    name: "Dr. Sari",
    role: l("Formulator R&D", "R&D Formulator"),
    lines: [
      l("Di sini semua formula dimulai. Sampel biasanya siap dalam sekitar satu bulan.", "Every formula starts here. Samples are usually ready in about a month."),
      l("Mau tahu soal BPOM dan Halal? Mampir ke meja legalitas di sudut kanan.", "Curious about BPOM and Halal? Stop by the legal desk in the right corner."),
    ],
  },
  3: {
    floor: 3,
    name: "Pak Budi",
    role: l("Supervisor Produksi", "Production Supervisor"),
    lines: [
      l("Hati-hati ya, jalur filling sedang berjalan. Lewat celah di sisi kanan conveyor.", "Careful, the filling line is running. Use the gap on the right of the conveyor."),
      l("Setiap batch dicek tim QC sebelum masuk packaging.", "Every batch is checked by QC before it goes to packaging."),
    ],
  },
  4: {
    floor: 4,
    name: "Dimas",
    role: l("Community Host", "Community Host"),
    lines: [
      l("Selamat datang di rooftop! Lihat taman bahan alami di sisi kiri.", "Welcome to the rooftop! Check out the ingredient garden on the left."),
      l("Lounge di sebelah kanan cocok buat ngobrol bareng tamu lain.", "The lounge on the right is a great spot to chat with other guests."),
    ],
  },
};

/** Prompt zone in front of the elevator door. */
export const ELEVATOR_ZONE_RADIUS = 1.9;

export function elevatorZone(floor: FloorNumber): { x: number; z: number; r: number } {
  const door = elevatorDoor(floor);
  return { x: door.x, z: door.z + 1.4, r: ELEVATOR_ZONE_RADIUS };
}

export type PromptZone = { kind: "elevator"; x: number; z: number; r: number } | { kind: "station"; id: string; x: number; z: number; r: number } | { kind: "seat"; table: string; seat: number; x: number; z: number; r: number } | { kind: "door"; x: number; z: number; r: number };

/** In front of the owner room's sliding door. */
export const OWNER_DOOR_ZONE = { x: LAB.mezz.door.maxX + 0.7, z: (LAB.mezz.door.minZ + LAB.mezz.door.maxZ) / 2, r: 1.1 };

export function promptZones(floor: FloorNumber, ownerAccess = false): PromptZone[] {
  return [...(floor === 2 && !ownerAccess ? [{ kind: "door" as const, ...OWNER_DOOR_ZONE }] : []), { kind: "elevator", ...elevatorZone(floor) }, ...stationsOn(floor).map((s) => ({ kind: "station" as const, id: s.id, x: s.x, z: s.z, r: s.r })), ...seatZones(floor)];
}
