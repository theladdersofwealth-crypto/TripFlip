// 홈 히어로 및 대표 여행지 카드 배경 실제 사진 (위키미디어 공용 상업 이용 가능 라이선스)
// 출처·작가·라이선스 상세: docs/hero-photos-license.md
export interface HeroPhoto {
  src: string;
  credit: string;
  license: string;
  link: string;
}

export const HERO_PHOTOS: Record<string, HeroPhoto> = {
  "home-hero": {
    src: "/hero/home-hero.webp",
    credit: "Ввласенко",
    license: "CC BY-SA 3.0",
    link: "https://commons.wikimedia.org/wiki/File:Vltava_in_Prague_at_sunset.jpg",
  },
  NT: {
    src: "/hero/NT.webp",
    credit: "calflier001",
    license: "CC BY-SA 2.0",
    link: "https://commons.wikimedia.org/wiki/File:NHA_TRANG_BAY_VIETNAM_JAN_2012_(6964085533).jpg",
  },
  DN: {
    src: "/hero/DN.webp",
    credit: "Person-with-No Name",
    license: "CC BY 2.0",
    link: "https://commons.wikimedia.org/wiki/File:Da_Nang_Dragon_Bridge.jpg",
  },
  OS: {
    src: "/hero/OS.webp",
    credit: "DXR",
    license: "CC BY-SA 4.0",
    link: "https://commons.wikimedia.org/wiki/File:Dotonbori_Neon_Sign,_Osaka_20190415_1.jpg",
  },
  HK: {
    src: "/hero/HK.webp",
    credit: "Wilfredo Rodríguez (Wilfredor)",
    license: "CC0",
    link: "https://commons.wikimedia.org/wiki/File:International_Commerce_Centre_on_Victoria_Harbour.jpg",
  },
  PQ: {
    src: "/hero/PQ.webp",
    credit: "Elmschrat",
    license: "CC0",
    link: "https://commons.wikimedia.org/wiki/File:1_Phu_Quoc_sunset.jpg",
  },
  "tha-bangkok": {
    src: "/hero/tha-bangkok.webp",
    credit: "BerryJ",
    license: "CC BY-SA 4.0",
    link: "https://commons.wikimedia.org/wiki/File:The_sculptures_of_two_mythical_giant_demons,_Thotsakan_and_Sahatsadecha,_guarding_the_eastern_gate_of_the_main_chapel_of_Wat_Arun,_Bangkok.jpg",
  },
  "jap-tokyo": {
    src: "/hero/jap-tokyo.webp",
    credit: "David Kernan",
    license: "CC BY 4.0",
    link: "https://commons.wikimedia.org/wiki/File:Tokyo_Tower,_Minato_City.jpg",
  },
  "tai-taipei": {
    src: "/hero/tai-taipei.webp",
    credit: "CEphoto, Uwe Aranas",
    license: "CC BY-SA 3.0",
    link: "https://commons.wikimedia.org/wiki/File:Taipei_Taiwan_Taipei-101-Tower-01.jpg",
  },
};
