# 3fázový asynchronní motor s kotvou nakrátko — interaktivní 3D a WebXR simulace (SPŠE)

Výuková webová a VR aplikace pro střední průmyslovou školu elektrotechnickou (SPŠE) v souladu s řadou norem **ČSN EN IEC 60034**. Simulace spojuje přesné deterministické fyzikální jádro (jednofázové náhradní schéma typu T se skinefektem a 9prvkový RK4 integrátor) s procedurálním 3D modelem v Three.js, živými charakteristikami i nativní podporou headsetu **Meta Quest 3** přes WebXR.

- **Živá verze (GitHub Pages, HTTPS i pro Meta Quest 3):** https://roshak15.github.io/motor/

---

## Požadavky a instalace

- **Node.js** verze `>= 20` (ověřeno na `v26.4.0`) a `npm`
- Instalace závislostí:

```bash
npm install
```

---

## Dostupné příkazy

| Příkaz | Popis |
| --- | --- |
| `npm run dev` | Spustí lokální **HTTPS** vývojový server Vite (`https://localhost:5173`) se self-signed certifikátem (`@vitejs/plugin-basic-ssl`) pro WebXR. |
| `npm test` | Spustí kompletní sadu automatizovaných testů `Vitest` (fyzikální jádro + rozpočet scény a nulové alokace). |
| `npx tsc --noEmit` | Ověří přísnou typovou kontrolu TypeScriptu (`strict: true`, bez `any`). |
| `npm run build` | Vytvoří produkční sestavení do složky `dist/`. |
| `npm run calibrate` | Spustí offline deterministickou kalibraci parametrů T-schématu (`scripts/calibratePreset.ts`). |

---

## Ovládání na desktopu (bez VR brýlí)

- **3D scéna:** levé tlačítko myši = otáčení (`OrbitControls`), kolečko = přiblížení, pravé tlačítko = posun, kliknutí na díl motoru = zobrazení české informační karty se živými veličinami (13 vybratelných dílů / 12 konstrukčních celků).
- **Rozložit motor:** tlačítko **„Rozložit motor“** nebo plynulý posuvník `0–100 %` rozloží konstrukční díly za chodu; nad `25 %` se kostra statoru plynule zprůhlední pro přímý pohled na vzduchovou mezeru a klec rotoru.
- **Slow-Motion a stroboskopický jev:** posuvník `0,02×–1,00×` zpomalí vizualizaci rotoru a magnetického pole $\vec{B}_s$, pokud snímková frekvence displeje způsobuje stroboskopický aliasing u ~1500 min⁻¹.
- **Výukové scénáře:** Přímý rozběh (`DOL_START`), Hvězda–trojúhelník s 40 ms prodlevou i ručním tlačítkem **„Přepnout Y → D“** (`YD_START`), Skalární měnič `U/f` do `80 Hz` (`VFD_SCALAR_RAMP`), Reverzace protiproudem s volbou **„Odpojit při průchodu nulou“** (`PLUGGING_REVERSE`) a DC brzdění (`DC_INJECTION_STOP`).

---

## Připojení Meta Quest 3 (WebXR)

WebXR v prohlížeči Meta Quest Browser vyžaduje zabezpečené spojení **HTTPS**, které zajišťuje `@vitejs/plugin-basic-ssl`.

### Varianta A — Připojení přes Wi-Fi (stejná lokální síť LAN)

1. Připojte počítač i headset Meta Quest 3 ke stejné Wi-Fi síti.
2. Zjistěte lokální IP adresu počítače:
   - macOS: `ipconfig getifaddr en0`
   - Windows: `ipconfig` (IPv4 adresa)
   - Linux: `hostname -I`
3. Spusťte na počítači vývojový server:
   ```bash
   npm run dev
   ```
4. V prohlížeči **Meta Quest Browser** v headsetu otevřete adresu `https://<IP_POCITACE>:5173` (např. `https://192.168.1.42:5173`).
5. Protože jde o lokální vývojový certifikát (self-signed), potvrďte v prohlížeči upozornění zabezpečení: **Pokročilé (Advanced) → Pokračovat na web (Proceed)**.
6. Klikněte na tlačítko **„Vstoupit do VR (Quest 3)“**.

### Varianta B — Připojení přes USB kabel (`adb reverse`)

1. Povolte na Meta Quest 3 **Vývojářský režim (Developer Mode)** a připojte headset USB kabelem k počítači (v headsetu potvrďte ladění USB / *Allow USB debugging*).
2. Ověřte připojení a nastavte přesměrování portu `5173`:
   ```bash
   adb devices
   adb reverse tcp:5173 tcp:5173
   ```
3. Spusťte `npm run dev` na počítači.
4. V **Meta Quest Browseru** otevřete `https://localhost:5173`, potvrďte self-signed certifikát a klikněte na **„Vstoupit do VR (Quest 3)“**.

### Ovládání ve VR

- **Ruce (Hand Tracking):** gesto **pinch** (sevření palce a ukazováčku) namířené paprskem na 3D VR pult ovládá tlačítka a posuvníky; pinch v blízkosti motoru jej uchopí a otáčí v prostoru.
- **Ovladače Meta Quest Touch Plus:** tlačítko **Trigger** ovládá 3D VR pult paprskem; tlačítko **Squeeze (Grip)** uchopí a otáčí motor.
- **Obouruční škálování:** uchopením motoru oběma rukama (nebo oběma ovladači) jej plynule zvětšujete či zmenšujete v rozmezí **0,25× až 3,5×** kolem středu mezi rukama. Při ztrátě trackingu jedné ruky přechod zpět na jednoruční držení plynule naváže bez skoku.

---

## Struktura projektu

```text
src/
├── contracts/   # Sdílené TypeScript typy striktně v základních SI jednotkách
├── physics/     # Čistý výpočetní engine (T-schéma, U/f, DC brzdění, RK4, Zod presety)
├── scene/       # Procedurální 3D model Three.js, B_s, šipky toku výkonu, audit rozpočtu
├── xr/          # WebXR pro Meta Quest 3 (session, grab/scale, 3D VR pult)
└── ui/          # České desktopové UI, grafy, osciloskop, měřicí tabulka a převody jednotek
docs/physics.md  # Podrobná dokumentace matematického a fyzikálního modelu
scripts/         # Offline kalibrační skript (calibratePreset.ts)
tests/           # Automatizované testy (motorPhysics.test.ts, sceneBudget.test.ts)
```

---

## Dokumentace projektu

- [Metodika a pracovní list pro SPŠE](docs/METODIKA_SPSE.md) — laboratorní úlohy pro 3.–4. ročník (45 / 90 min).
- [Fyzikální a matematický model](docs/physics.md) — T-schéma, skinefekt, `U/f`, DC brzdění a 9prvkový RK4 integrátor.
- [Architektura aplikace](docs/ARCHITECTURE.md) — vrstvy, datový tok, 3D hierarchie pro *Exploded View* a WebXR (Meta Quest 3).
- [AI Handover (Master Context)](docs/AI_HANDOVER.md) — kompaktní přehled modulů, kontraktů, invariantů a přidání presetu.
- [Technický, fyzikální a WebXR audit](docs/AUDIT_REPORT.md) a [Audit fyziky a české terminologie](docs/PHYSICS_AND_TEXT_AUDIT.md) — nezávislé auditní zprávy.

---

## Poznámka k datasetu a rozsahu modelu

- Výchozí parametry v `src/physics/presets/siemens-1le1003-4kw.json` vycházejí ze štítkových cílů pro motor **Siemens SIMOTICS GP 1LE1003-1BB22-2AA4** (4 kW, 400 V D / 690 V Y, 50 Hz) se zdrojem označeným jako `"reference-dataset-spse"` (viz [docs/physics.md](docs/physics.md)).
- **Mimo rozsah (neimplementováno):** magnetická saturace, teplotní drift odporů v reálném čase, spínací harmonické PWM střídače, prostorové harmonické drážkování a dq model 5. řádu.

---

## Licence, ochranné známky a transparentnost vývoje

- **Zdrojový kód:** Šířeno pod licencí **MIT** (viz [`LICENSE`](LICENSE) a [`public/LICENSE.txt`](public/LICENSE.txt)). Produkční sestavení využívá knihovny `Three.js` a `Zod` (obě pod licencí MIT — úplná znění licencí třetích stran jsou v [`public/THIRD-PARTY-NOTICES.txt`](public/THIRD-PARTY-NOTICES.txt)).
- **Výukové materiály:** Licence **Creative Commons CC BY-SA 4.0** (Uveďte původ – Zachovejte licenci) se vztahuje výhradně na vlastní výukové materiály autora ([`docs/METODIKA_SPSE.md`](docs/METODIKA_SPSE.md), [`docs/physics.md`](docs/physics.md)). Materiály lze volně kopírovat, tisknout a upravovat pro výuku při uvedení autora a zachování stejné licence.
- **Ochranné známky:** Názvy *Siemens* a *SIMOTICS* jsou registrované ochranné známky společnosti Siemens AG. Tento projekt je nezávislý výukový simulátor využívající veřejná referenční štítková data (nejde o tovární měřicí protokol) a není společností Siemens AG schválen ani podporován.
- **Transparentnost vývoje (AI):** Samotná aplikace za běhu žádnou umělou inteligenci neobsahuje — běží na čistě deterministickém fyzikálním modelu ověřeném nezávislým referenčním přepočtem a 44 automatizovanými testy. Zdrojový kód, testy a metodické podklady však vznikly formou lidsky řízeného vývoje s pomocí AI nástrojů.
