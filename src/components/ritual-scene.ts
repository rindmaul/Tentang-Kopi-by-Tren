// SVG adegan ritual "Dari Biji ke Cangkir".
// Sumber: demo ADEMO/index.html (referensi utama), dipertahankan agar bentuk
// ilustrasi sama persis. Animasi dijalankan oleh CoffeeRitual.tsx.
export const ritualSvg = String.raw`<svg id="svg" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" role="img"
                   aria-label="Ilustrasi perjalanan kopi: biji kopi, mesin giling, barista menyeduh, lalu pelanggan menikmati kopinya.">
                <defs>
                  <radialGradient id="gBeanR" cx=".36" cy=".3" r=".9">
                    <stop offset="0" stop-color="#a1704a"/><stop offset=".45" stop-color="#6b4026"/><stop offset="1" stop-color="#2f1a0d"/>
                  </radialGradient>
                  <radialGradient id="gGlow">
                    <stop offset="0" stop-color="#f0b46a" stop-opacity=".24"/>
                    <stop offset=".55" stop-color="#d89048" stop-opacity=".08"/>
                    <stop offset="1" stop-color="#d89048" stop-opacity="0"/>
                  </radialGradient>
                  <radialGradient id="gLamp">
                    <stop offset="0" stop-color="#ffdca0" stop-opacity=".42"/>
                    <stop offset="1" stop-color="#ffdca0" stop-opacity="0"/>
                  </radialGradient>
                  <linearGradient id="gBeam" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#ffdca0" stop-opacity=".16"/><stop offset="1" stop-color="#ffdca0" stop-opacity="0"/>
                  </linearGradient>
                  <linearGradient id="gCounter" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#744f36"/><stop offset=".1" stop-color="#5e3f2a"/><stop offset="1" stop-color="#34200f"/>
                  </linearGradient>
                  <linearGradient id="gGlass" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".25" stop-color="#fff" stop-opacity=".06"/>
                    <stop offset=".75" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/>
                  </linearGradient>
                  <linearGradient id="gCoffee" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#c98a44"/><stop offset=".22" stop-color="#8d5124"/><stop offset="1" stop-color="#3d1e0d"/>
                  </linearGradient>
                  <linearGradient id="gCeramic" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#f6ecda"/><stop offset=".6" stop-color="#dccbac"/><stop offset="1" stop-color="#ad997b"/>
                  </linearGradient>
                  <linearGradient id="gCopper" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="#e6a76a"/><stop offset=".55" stop-color="#ae6f3a"/><stop offset="1" stop-color="#704423"/>
                  </linearGradient>
                  <linearGradient id="gMachine" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#4c3426"/><stop offset=".5" stop-color="#33231a"/><stop offset="1" stop-color="#221610"/>
                  </linearGradient>
                  <linearGradient id="gSmoke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#f3e2c6" stop-opacity=".3"/><stop offset=".5" stop-color="#f3e2c6" stop-opacity=".08"/><stop offset="1" stop-color="#f3e2c6" stop-opacity=".2"/>
                  </linearGradient>
                  <linearGradient id="gLeaf" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#32563b"/><stop offset="1" stop-color="#5f8a55"/>
                  </linearGradient>
                  <linearGradient id="gWindow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#ffd9a0" stop-opacity=".3"/><stop offset="1" stop-color="#ffd9a0" stop-opacity=".03"/>
                  </linearGradient>
                  <filter id="soft" filterUnits="userSpaceOnUse" x="0" y="0" width="800" height="600"><feGaussianBlur stdDeviation="3"/></filter>

                  <!-- Biji kopi: sisi datar dengan celah, tekstur matte -->
                  <g id="bean">
                    <path d="M 1 -46 C 22 -45 34 -24 33 3 C 32 28 19 46 -1 46 C -23 46 -33 25 -32 -2 C -31 -27 -19 -46 1 -46 Z" fill="url(#gBeanR)"/>
                    <path d="M 1 -46 C 22 -45 34 -24 33 3 C 32 28 19 46 -1 46 C -23 46 -33 25 -32 -2 C -31 -27 -19 -46 1 -46 Z" fill="none" stroke="#22110a" stroke-opacity=".5" stroke-width="1.8"/>
                    <ellipse cx="-14" cy="-16" rx="10" ry="19" fill="#f0d2a8" opacity=".09" transform="rotate(10 -14 -16)"/>
                    <path d="M 2 -44 C 13 -28 -9 -12 3 2 C 14 16 -8 30 0 44" fill="none" stroke="#1b0d06" stroke-width="6" stroke-linecap="round"/>
                    <path d="M 2 -44 C 13 -28 -9 -12 3 2 C 14 16 -8 30 0 44" fill="none" stroke="#c18f60" stroke-opacity=".32" stroke-width="1.2" transform="translate(4.2 0)"/>
                    <path d="M 2 -44 C 13 -28 -9 -12 3 2 C 14 16 -8 30 0 44" fill="none" stroke="#c18f60" stroke-opacity=".2" stroke-width="1" transform="translate(-4 0)"/>
                    <g fill="#1b0d06" opacity=".34">
                      <circle cx="-19" cy="8" r="1.3"/><circle cx="-11" cy="26" r="1.1"/><circle cx="17" cy="-22" r="1.2"/><circle cx="22" cy="14" r="1.4"/>
                      <circle cx="-8" cy="-30" r="1"/><circle cx="12" cy="32" r="1.2"/><circle cx="-23" cy="-12" r="1"/><circle cx="19" cy="-6" r="1"/>
                    </g>
                    <g fill="#d9aa77" opacity=".22">
                      <circle cx="-17" cy="-24" r="1.2"/><circle cx="14" cy="22" r="1"/><circle cx="-21" cy="18" r="1"/><circle cx="23" cy="-12" r="1.1"/><circle cx="-6" cy="38" r="1"/>
                    </g>
                  </g>
                  <g id="leaf">
                    <path d="M0 0 C 14 -17 46 -19 72 0 C 46 17 14 15 0 0 Z" fill="url(#gLeaf)"/>
                    <path d="M3 0 L 64 0" stroke="#1d3324" stroke-width="1.2" opacity=".6"/>
                  </g>
                  <clipPath id="hopClip"><polygon points="-175,70 -45,70 -85,205 -135,205"/></clipPath>
                  <clipPath id="burrClip"><circle cx="-122" cy="378" r="25"/></clipPath>
                  <clipPath id="glassClip"><path d="M -35 -76 C -37 -50 -35 -18 -28 -9 Q -25 -6 -19 -6 L 19 -6 Q 25 -6 28 -9 C 35 -18 37 -50 35 -76 Z"/></clipPath>
                </defs>

                <!-- Latar yang bergeser lebih lambat (paralaks) -->
                <g filter="url(#soft)"><g id="bg"></g></g>

                <g id="world">
                  <g id="glows">
                    <circle cx="400" cy="290" r="300" fill="url(#gGlow)"/>
                    <circle cx="1200" cy="290" r="300" fill="url(#gGlow)"/>
                    <circle cx="2000" cy="290" r="300" fill="url(#gGlow)"/>
                    <circle cx="2800" cy="280" r="340" fill="url(#gGlow)"/>
                  </g>

                  <!-- Meja panjang yang menyambung semua adegan -->
                  <g id="counter">
                    <rect x="-400" y="470" width="4000" height="140" fill="url(#gCounter)"/>
                    <g stroke="#000" stroke-opacity=".2" stroke-width="2" id="planks"></g>
                  </g>

                  <!-- 01 Biji -->
                  <g id="s1">
                    <ellipse cx="196" cy="473" rx="58" ry="6" fill="#000" opacity=".35"/>
                    <path d="M 166 438 L 226 438 L 218 472 L 174 472 Z" fill="#b5673f"/>
                    <rect x="161" y="429" width="70" height="12" rx="3" fill="#c97a4e"/>
                  </g>

                  <!-- 02 Giling (grup berpusat di posisi dripper) -->
                  <g id="s2" transform="translate(1262 0)">
                    <ellipse cx="-122" cy="473" rx="78" ry="6" fill="#000" opacity=".35"/>
                    <g id="grinder">
                      <rect x="-188" y="452" width="126" height="18" rx="5" fill="#2a1b13"/>
                      <rect x="-188" y="452" width="126" height="3" rx="1.5" fill="#d3a96c" opacity=".7"/>
                      <rect x="-170" y="258" width="95" height="196" rx="14" fill="url(#gMachine)"/>
                      <rect x="-170" y="268" width="95" height="3" fill="#d3a96c" opacity=".8"/>
                      <rect x="-162" y="276" width="79" height="168" rx="10" fill="#150c07" opacity=".3"/>
                      <rect x="-152" y="205" width="84" height="56" rx="10" fill="url(#gMachine)"/>
                      <rect x="-152" y="232" width="84" height="5" fill="#d3a96c" opacity=".85"/>
                      <rect x="-70" y="222" width="64" height="28" rx="8" fill="url(#gMachine)"/>
                      <polygon points="-24,246 24,246 12,274 -12,274" fill="#2b1a11" stroke="#d3a96c" stroke-opacity=".55"/>

                      <!-- layar dosis -->
                      <rect x="-156" y="282" width="67" height="46" rx="7" fill="#120a06" stroke="#d3a96c" stroke-opacity=".5"/>
                      <text x="-122" y="294" text-anchor="middle" font-family="Outfit, sans-serif" font-size="7.5" letter-spacing="1.4" fill="#e3b886" opacity=".7">DOSIS</text>
                      <text id="dose" x="-122" y="314" text-anchor="middle" font-family="Outfit, sans-serif" font-size="18" font-weight="500" fill="#f0d5ab">0 g</text>
                      <rect x="-146" y="319" width="48" height="3" rx="1.5" fill="#f0b25a" opacity=".2"/>
                      <rect id="doseBar" x="-146" y="319" width="0" height="3" rx="1.5" fill="#f4b95e"/>

                      <!-- jendela pisau giling (burr) yang berputar -->
                      <circle cx="-122" cy="378" r="30" fill="#2a1b13" stroke="#d3a96c" stroke-opacity=".7" stroke-width="2"/>
                      <circle cx="-122" cy="378" r="25" fill="#0f0704"/>
                      <g clip-path="url(#burrClip)">
                        <g id="burr"></g>
                        <circle id="burrBlur" cx="-122" cy="378" r="22" fill="#f0b25a" opacity="0"/>
                      </g>
                      <path d="M -142 368 A 22 22 0 0 1 -114 356" stroke="#fff" stroke-opacity=".24" fill="none" stroke-width="2.6" stroke-linecap="round"/>

                      <!-- kenop -->
                      <circle cx="-146" cy="428" r="8" fill="#1a100a" stroke="#d3a96c" stroke-opacity=".65"/>
                      <g id="dial"><line x1="-146" y1="421" x2="-146" y2="427" stroke="#f0d5ab" stroke-width="2" stroke-linecap="round"/></g>
                      <circle cx="-122" cy="428" r="3.5" fill="#3b281c"/>
                      <circle id="led" cx="-100" cy="428" r="3.5" fill="#f0a64a"/>

                      <g clip-path="url(#hopClip)"><g id="pile"></g></g>
                      <g id="flyers"></g>
                      <polygon points="-175,70 -45,70 -85,205 -135,205" fill="url(#gSmoke)" stroke="#f3e2c6" stroke-opacity=".45"/>
                      <path d="M -160 80 L -126 198" stroke="#fff" stroke-opacity=".2" stroke-width="3" stroke-linecap="round"/>
                      <rect x="-182" y="62" width="144" height="10" rx="4" fill="#3a2417" stroke="#d3a96c" stroke-opacity=".45"/>
                    </g>
                    <line id="gStream" x1="0" y1="274" x2="0" y2="300" stroke="#3b2113" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="5 3" opacity="0"/>
                    <g id="grounds"></g>
                    <g id="puffs"></g>
                    <g id="aroma" fill="none" stroke="#f6ead4" stroke-width="2.6" stroke-linecap="round"></g>
                  </g>

                  <!-- 03 Seduh: badan barista -->
                  <g id="s3back" transform="translate(1840 0)">
                    <g id="baristaBody">
                      <rect x="280" y="188" width="26" height="36" fill="#b9825c"/>
                      <path d="M 252 236 Q 252 220 270 218 L 330 218 Q 348 220 348 236 L 352 470 L 248 470 Z" fill="#efe3cb"/>
                      <path d="M 262 262 L 338 262 L 342 470 L 258 470 Z" fill="#3b261b"/>
                      <path d="M 272 224 L 284 262 M 330 224 L 322 262" stroke="#3b261b" stroke-width="5" stroke-linecap="round"/>
                      <rect x="268" y="280" width="64" height="38" rx="7" fill="none" stroke="#f1e3c8" stroke-opacity=".6" stroke-dasharray="3 3"/>
                      <text x="300" y="296" text-anchor="middle" font-family="Outfit, sans-serif" font-size="9" font-weight="500" fill="#f1e3c8">logo</text>
                      <text x="300" y="309" text-anchor="middle" font-family="Outfit, sans-serif" font-size="9" font-weight="500" fill="#f1e3c8">tentang kopi</text>
                      <rect x="284" y="372" width="36" height="28" rx="4" fill="#2c1a11"/>
                      <circle cx="290" cy="162" r="34" fill="#b9825c"/>
                      <ellipse cx="305" cy="168" rx="6" ry="8" fill="#a06f4c"/>
                      <path d="M 304 150 C 326 154 326 184 312 196 C 314 180 310 164 304 150 Z" fill="#2a1a12"/>
                      <!-- topi berbentuk cup kopi (terbalik), coklat -->
                      <g id="cupHat">
                        <path d="M 252 147 L 328 147 L 317 104 L 263 104 Z" fill="#7d4a2b"/>
                        <path d="M 259.9 116 L 320.1 116 L 324.7 134 L 255.3 134 Z" fill="#a86a3e"/>
                        <rect x="261" y="97" width="58" height="8" rx="4" fill="#5b3620"/>
                        <rect x="248" y="142" width="84" height="9" rx="4.5" fill="#6a3f25"/>
                        <path d="M 266 108 L 259 142" stroke="#fff" stroke-opacity=".2" stroke-width="3" stroke-linecap="round"/>
                      </g>
                      <circle cx="274" cy="168" r="2.7" fill="#2a1a12"/>
                      <path d="M 267 160 q 8 -4 14 0" stroke="#2a1a12" stroke-width="2" fill="none" stroke-linecap="round"/>
                      <circle cx="257" cy="174" r="4" fill="#c4906a"/>
                      <path d="M 266 184 q 7 5 14 0" stroke="#6b3a2a" stroke-width="2" fill="none" stroke-linecap="round"/>
                    </g>
                  </g>

                  <!-- 04 Nikmati: latar dan badan pelanggan -->
                  <g id="s4back" transform="translate(2780 0)">
                    <path d="M 20 330 L 20 130 Q 20 40 130 40 Q 240 40 240 130 L 240 330 Z" fill="url(#gWindow)" stroke="#f0d5ab" stroke-opacity=".22"/>
                    <path d="M 130 40 L 130 330 M 20 180 L 240 180" stroke="#f0d5ab" stroke-opacity=".18" stroke-width="2"/>
                    <rect x="182" y="212" width="18" height="258" rx="7" fill="#3a2416"/>
                    <rect x="176" y="204" width="30" height="14" rx="6" fill="#4a2e1d"/>
                    <ellipse cx="-140" cy="472" rx="58" ry="6" fill="#000" opacity=".35"/>
                    <ellipse cx="-140" cy="466" rx="52" ry="6" fill="#efe3cb"/>
                    <ellipse cx="-140" cy="464" rx="38" ry="4" fill="#d3c1a1"/>
                    <g transform="translate(-140 462)">
                      <path d="M -30 -2 C -28 -22 -8 -30 0 -30 C 8 -30 28 -22 30 -2 C 20 -10 12 -12 0 -12 C -12 -12 -20 -10 -30 -2 Z" fill="#cf9244"/>
                      <path d="M -14 -26 L -10 -14 M 0 -29 L 0 -13 M 14 -26 L 10 -14" stroke="#8f5a22" stroke-width="1.6" stroke-linecap="round"/>
                    </g>
                    <rect x="96" y="222" width="22" height="30" fill="#e3b08a"/>
                    <!-- jaket denim + kaos putih -->
                    <path d="M 70 238 Q 70 222 88 220 L 148 220 Q 166 222 166 238 L 172 470 L 64 470 Z" fill="#4f6c8c"/>
                    <path d="M 92 222 L 112 258 L 134 222 Z" fill="#f3eadb"/>
                    <path d="M 84 221 L 106 258 L 92 266 L 72 238 Z" fill="#3e5873"/>
                    <path d="M 140 221 L 116 258 L 130 266 L 156 240 Z" fill="#3e5873"/>
                    <path d="M 112 262 L 114 470" stroke="#3a5069" stroke-width="2.4"/>
                    <circle cx="113" cy="290" r="2.6" fill="#d3a96c"/><circle cx="113.5" cy="330" r="2.6" fill="#d3a96c"/><circle cx="114" cy="370" r="2.6" fill="#d3a96c"/>
                    <rect x="130" y="320" width="26" height="22" rx="3" fill="none" stroke="#3a5069" stroke-width="2"/>
                    <g id="head">
                      <circle cx="110" cy="172" r="34" fill="#e3b08a"/>
                      <ellipse cx="126" cy="178" rx="6" ry="8" fill="#c99671"/>
                      <path d="M 80 160 C 76 126 114 116 140 132 C 152 146 150 176 144 192 C 134 176 122 160 106 154 C 96 152 86 154 80 160 Z" fill="#2c1b12"/>
                      <circle cx="142" cy="140" r="15" fill="#2c1b12"/>
                      <circle cx="77" cy="178" r="4.2" fill="#edbf9b"/>
                      <g id="eyeOpen"><circle cx="93" cy="168" r="2.7" fill="#2c1b12"/></g>
                      <path id="eyeShut" d="M 87 168 q 6 5 12 0" stroke="#2c1b12" stroke-width="2.2" fill="none" stroke-linecap="round" opacity="0"/>
                      <ellipse id="blush" cx="98" cy="182" rx="8" ry="4.5" fill="#e0715f" opacity="0"/>
                      <path id="smile" d="M 86 192 q 7 6 14 0" stroke="#8a4a3a" stroke-width="2" fill="none" stroke-linecap="round"/>
                    </g>
                  </g>

                  <rect x="-400" y="468.5" width="4000" height="3" fill="#f0c18a" opacity=".25"/>

                  <!-- Objek yang ikut berpindah dari adegan ke adegan -->
                  <ellipse id="unitShadow" cx="0" cy="472" rx="62" ry="7" fill="#000" opacity=".38"/>
                  <g id="unit">
                    <g id="glass">
                      <!-- gagang -->
                      <path d="M 37 -66 C 68 -70 68 -26 31 -22" fill="none" stroke="#2a150a" stroke-opacity=".28" stroke-width="9" stroke-linecap="round"/>
                      <path d="M 37 -66 C 68 -70 68 -26 31 -22" fill="none" stroke="#f6eee0" stroke-opacity=".5" stroke-width="6.5" stroke-linecap="round"/>
                      <path d="M 40 -62 C 62 -64 62 -32 34 -27" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.6" stroke-linecap="round"/>
                      <!-- badan cangkir kaca -->
                      <path d="M -38 -78 C -40 -50 -38 -14 -30 -5 Q -26 0 -20 0 L 20 0 Q 26 0 30 -5 C 38 -14 40 -50 38 -78 Z" fill="#150a05" fill-opacity=".3"/>
                      <path d="M -38 -78 C -40 -50 -38 -14 -30 -5 Q -26 0 -20 0 L 20 0 Q 26 0 30 -5 C 38 -14 40 -50 38 -78 Z" fill="url(#gGlass)"/>
                      <g clip-path="url(#glassClip)"><rect id="coffee" x="-50" y="-6" width="100" height="0" fill="url(#gCoffee)"/></g>
                      <ellipse id="surface" cx="0" cy="-6" rx="35" ry="4.5" fill="#c58a45" opacity="0"/>
                      <path d="M -38 -78 C -40 -50 -38 -14 -30 -5 Q -26 0 -20 0 L 20 0 Q 26 0 30 -5 C 38 -14 40 -50 38 -78" fill="none" stroke="#f6eee0" stroke-opacity=".55" stroke-width="1.6"/>
                      <path d="M -26 -3 Q 0 3 26 -3" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.4"/>
                      <ellipse cx="0" cy="-78" rx="38" ry="7" fill="#fff" fill-opacity=".05" stroke="#f6eee0" stroke-opacity=".5" stroke-width="1.4"/>
                      <path d="M -31 -68 C -33 -48 -31 -24 -27 -14" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>
                      <g id="steamMug" fill="none" stroke="#f6ead4" stroke-width="3" stroke-linecap="round"></g>
                    </g>
                    <g id="dripper">
                      <path d="M 60 -138 q 24 2 24 15 q 0 11 -24 9" fill="none" stroke="#dccbac" stroke-width="6" stroke-linecap="round"/>
                      <rect x="-52" y="-85" width="104" height="8" rx="3" fill="url(#gCeramic)"/>
                      <path d="M -62 -148 L 62 -148 L 20 -84 L -20 -84 Z" fill="url(#gCeramic)"/>
                      <path d="M -40 -146 L -13 -86 M -20 -146 L -6 -86 M 0 -146 L 0 -86 M 20 -146 L 6 -86 M 40 -146 L 13 -86" stroke="#8a7456" stroke-opacity=".35" stroke-width="1.2"/>
                      <ellipse cx="0" cy="-148" rx="62" ry="9" fill="#f0e5cf"/>
                      <ellipse cx="0" cy="-148" rx="55" ry="7" fill="#2a170d"/>
                      <path id="mound" d="M -48 -146 Q 0 -146 48 -146 Q 0 -140 -48 -146 Z" fill="#4a2c19" stroke="#8a5a36" stroke-opacity=".4"/>
                    </g>
                    <path id="drip" d="M 0 -84 L 0 -10" stroke="#7b4a24" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="5 6" opacity="0"/>
                  </g>

                  <!-- 03 Seduh: lengan dan teko -->
                  <g id="s3front" transform="translate(1840 0)">
                    <g id="steamCones" fill="none" stroke="#f6ead4" stroke-width="3" stroke-linecap="round"></g>
                    <polyline id="bSleeve" fill="none" stroke="#efe3cb" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>
                    <polyline id="bFore" fill="none" stroke="#b9825c" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
                    <path id="stream" fill="none" stroke="#e4f1f8" stroke-width="2.4" stroke-linecap="round" opacity="0"/>
                    <path id="streamHalo" fill="none" stroke="#e4f1f8" stroke-width="6" stroke-linecap="round" opacity="0"/>
                    <g id="kettle">
                      <path d="M -84 18 C -116 18, -128 -24, -150 -34 C -160 -38, -168 -30, -172 -22" fill="none" stroke="url(#gCopper)" stroke-width="9" stroke-linecap="round"/>
                      <rect x="-90" y="-28" width="74" height="60" rx="16" fill="url(#gCopper)"/>
                      <rect x="-90" y="-8" width="74" height="4" fill="#3a2314" opacity=".35"/>
                      <path d="M -78 -28 Q -53 -46 -28 -28 Z" fill="#8a5630"/>
                      <circle cx="-53" cy="-44" r="5" fill="#2a1a10"/>
                      <path d="M -18 -18 C 22 -30 28 20 -18 24" fill="none" stroke="#2a1a10" stroke-width="7" stroke-linecap="round"/>
                      <path d="M -80 -20 L -80 24" stroke="#fff" stroke-opacity=".25" stroke-width="4" stroke-linecap="round"/>
                    </g>
                    <circle id="bHand" r="12.5" fill="#b9825c"/>
                  </g>

                  <!-- 04 Nikmati: lengan pelanggan -->
                  <g id="s4front" transform="translate(2780 0)">
                    <polyline id="cSleeve" fill="none" stroke="#4f6c8c" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle id="cHand" r="11.5" fill="#e3b08a"/>
                    <g id="sparks" fill="#ffdca0">
                      <path d="M 150 96 l 3 8 l 8 3 l -8 3 l -3 8 l -3 -8 l -8 -3 l 8 -3 Z"/>
                      <path d="M 52 112 l 2 6 l 6 2 l -6 2 l -2 6 l -2 -6 l -6 -2 l 6 -2 Z"/>
                      <path d="M 176 150 l 2 5 l 5 2 l -5 2 l -2 5 l -2 -5 l -5 -2 l 5 -2 Z"/>
                    </g>
                  </g>
                </g>

                <g id="fg"></g>
              </svg>`;
