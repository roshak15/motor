# Technický, fyzikální a WebXR audit repozitáře `motor-sim`

**Datum auditu:** 2026-11-27  
**Předmět auditu:** 3fázový asynchronní motor s kotvou nakrátko pro SPŠE (TypeScript, Three.js, WebXR Meta Quest 3)  
**Režim auditu:** Striktní read-only nad zdrojovým repozitářem; veškerá instalace, sestavení, kalibrace, nezávislé přepočty a mutační testy proběhly výhradně v izolované kopii `/tmp/motor-audit-fe4a3011` (následně smazané).

---

## 1. Identifikace a prostředí

### 1.1 Verze nástrojů a výchozí stav repozitáře
- **Commit `HEAD`:** `2ed291b3ab0decd193f3bf9190d0f0cb9a93f9d6`
- **Node.js:** `v26.4.0`
- **npm:** `11.17.0`
- **Izolované pískoviště:** `/tmp/motor-audit-fe4a3011` (smazáno po dokončení auditu)

**`git status --short` před zahájením auditu** (pracovní strom obsahoval 8 již dříve rozpracovaných souborů; k tomuto přesnému stavu se vztahují všechna čísla řádků z `nl -ba`):
```text
 M src/scene/MotorSceneController.ts
 M src/scene/motorGeometryBuilder.ts
 M src/scene/motorPartsCatalog.ts
 M src/ui/DesktopUiController.ts
 M src/ui/staticCharacteristicChart.ts
 M src/ui/stroboscopeDetector.ts
 M src/ui/styles.css
 M src/xr/vrControlConsole.ts
```

**`git status --short` po dokončení auditu** (žádný existující soubor nebyl změněn; přibyl výhradně `docs/AUDIT_REPORT.md`):
```text
 M src/scene/MotorSceneController.ts
 M src/scene/motorGeometryBuilder.ts
 M src/scene/motorPartsCatalog.ts
 M src/ui/DesktopUiController.ts
 M src/ui/staticCharacteristicChart.ts
 M src/ui/stroboscopeDetector.ts
 M src/ui/styles.css
 M src/xr/vrControlConsole.ts
?? docs/AUDIT_REPORT.md
```

### 1.2 Přehled spuštěných příkazů v `/tmp/motor-audit-fe4a3011`

| Příkaz (v `/tmp/motor-audit-fe4a3011`) | Exit kód | Faktický výsledek |
| --- | ---: | --- |
| `npm ci` | `0` | Nainstalováno 61 balíčků (auditováno 62 balíčků), `0` zranitelností |
| `npm test` (`vitest run`) | `0` | `2` testovací soubory, `23 / 23` testů `PASS` (`1,06 s`) |
| `npx tsc --noEmit` | `0` | Bez typových chyb (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`) |
| `npm run build` (`vite build`) | `0` | `137` modulů transformováno do `dist/` za `559 ms` |
| `npm audit --json` | `0` | `0` zranitelností celkem (`prod: 3`, `dev: 110`, `optional: 55`, `total: 112`) |
| `npm audit --omit=dev --json` | `0` | `0` zranitelností v produkčních závislostech |
| `npx tsx scripts/calibratePreset.ts` + `diff -u` | `0` | Byte-for-byte identický výstup s `src/physics/presets/siemens-1le1003-4kw.json` (`diff` prázdný) |
| `npx tsx audit_independent_physics.ts` | `0` | Nezávislý přepočet T-schématu, `U/f`, `D→Y`, `DC_INJECTION` a `57 600 000` kroků RK4 (8 h) |
| `node run_mutations.mjs` | `0` | `5` mikro-mutací s okamžitou obnovou souborů (`4 KILLED`, `1 SURVIVED`) |

### 1.3 Produkční bundle (`dist/`) — přesné velikosti a kontrola úniku dev balíčků

Varovný práh auditu pro celkový JS bundle: **`> 1 000 000 B` raw** / **`> 300 000 B` gzip**.

| Soubor v `dist/` | Nekomprimovaná velikost (raw) | Komprimovaná velikost (`gzip -c`) | Stav vůči prahu |
| --- | ---: | ---: | --- |
| `dist/assets/index--Fam5PAE.js` | `772 890 B` (`772,89 kB`) | `196 765 B` (`196,77 kB`) | `PASS` (`77,3 %` raw / `65,6 %` gzip limitu) |
| `dist/assets/index--WEu--XE.css` | `6 118 B` (`6,12 kB`) | `1 950 B` (`1,95 kB`) | `PASS` |
| `dist/index.html` | `455 B` (`0,46 kB`) | `337 B` (`0,34 kB`) | `PASS` |
| **Celkem `dist/`** | **`779 463 B` (`779,46 kB`)** | **`199 052 B` (`199,05 kB`)** | **`PASS`** |

- **Kontrola dev-only balíčků v `dist/` (`REPRODUKOVÁNO`):** Vyhledání řetězců `plugin-basic-ssl`, `selfsigned`, `@vitest` a `vitest` nad celou složkou `dist/` vrátilo `0` výskytů. Produkční bundle obsahuje pouze aplikační kód, `three` a `zod`.
- **Souhrn `npm audit` (`REPRODUKOVÁNO`):** `info: 0`, `low: 0`, `moderate: 0`, `high: 0`, `critical: 0` jak pro kompletní strom závislostí (`total: 112`), tak pro produkční podmnožinu (`--omit=dev`, `prod: 3` — `three`, `zod`).

---

## 2. Semafor 7 oblastí hloubkové kontroly

| # | Kontrolovaná oblast | Stav | Faktický důkaz a shrnutí |
| --- | --- | --- | --- |
| **1** | **Fyzikální model, shoda s `docs/physics.md`, kalibrace a `float64`** | `PASS WITH WARNINGS` | `REPRODUKOVÁNO`: Nezávislý přepočet T-schématu, výkonové bilance (`reziduum = 0 W`), poměru `1/3` při `D → Y` (`odchylka ≤ 1,67·10⁻¹⁶`), zákona `U/f` s útlumem `0,05–0,5 Hz`, znamének v rekuperaci/protiproudu a momentu/výkonů `DC_INJECTION` souhlasí na `≤ 9,09·10⁻¹³`. Kalibrace je bitově deterministická. 8h běh (`57,6·10⁶` kroků) drží úhly v `[0, 2π)` (`ULP = 8,88·10⁻¹⁶ rad`) a reziduum mechanické energie `3,59 mJ` při `117,1 MJ` práce. Varování: `F-06` (`airGapFluxRatio` v DC režimu nezohledňuje stínění otáčející se klece). |
| **2** | **Mutační prověrka síly unit testů** | `PASS WITH WARNINGS` | `REPRODUKOVÁNO`: `4 / 5` cílených mikro-mutací (`M1` až `M4`) testy okamžitě zachytily (`KILLED`), včetně odchylky výkonové bilance o `+0,1 %`. Mutace `M5` (`this.camera.position.clone()` v per-frame bloku) přežila (`SURVIVED`), protože regex v `tests/sceneBudget.test.ts:99-100` kontroluje jen `new (THREE.)?(Vector2|...)` (viz `F-04`). |
| **3** | **Paměť a životní cyklus Three.js / DOM** | `PASS WITH WARNINGS` | `DOLOŽENO KÓDEM`: Všechny `BufferGeometry`, `Material`, `InstancedMesh`, `CanvasTexture`, `PMREMGenerator`, `RoomEnvironment`, `WebGLRenderTarget` a listenery ve `src/scene/*` a `src/xr/*` mají párové uvolnění v `dispose()`. Ve vrstvě `src/ui/*` chybí `.disconnect()` pro `2× ResizeObserver` a metoda `dispose()` (viz `F-08`). |
| **4a** | **Výkon a WebXR — statická analýza kódu** | `PASS WITH WARNINGS` | `REPRODUKOVÁNO` / `DOLOŽENO KÓDEM`: Scéna má při 100 % rozložení včetně VR pultu a rukou `60` draw calls (`< 150`) a `27 756` trojúhelníků (`< 400 000`). `GrabScaleController` korektně ošetřuje ztrátu trackingu jedné ruky i `NaN`. Varování: `MotorSimulator.step()` alokuje ~`46 000` krátkodobých objektů/s (`F-04`) a při návratu `VR → Desktop` se nevolá přepočet `resize()` po `sessionend` (`F-07`). |
| **4b** | **Výkon a WebXR — běh na fyzickém zařízení** | `NEOVĚŘENO` | `NEOVĚŘENO (vyžaduje fyzický Meta Quest 3)`: Reálné snímkové časy na SoC Snapdragon XR2 Gen 2 (72/90/120 Hz), chování Meta Quest Browseru při přechodu `immersive-vr` a stabilita hand-trackingu při zakrytí rukou nelze ověřit bez fyzického headsetu (viz sekce 6). |
| **5** | **Stavová konzistence Desktop UI vs. 3D VR pult** | `FAIL` | `REPRODUKOVÁNO` / `DOLOŽENO KÓDEM`: Zamknutí `50 Hz` v `GRID_DIRECT` funguje v obou rozhraních. Potvrzeny však 3 funkční nekonzistence (`MEDIUM`): ruční `STOP (OPEN)` či `DC brzda` během 40ms prodlevy `Y → D` (a `STOP` před `2,0 s` v `DC_INJECTION_STOP`) je přepsán časovačem a motor se sám sepne pod napětí (`F-01`); volba `Odpojit při průchodu nulou` nefunguje při ruční reverzaci (`F-02`); desktopové prvky `#sel-supply`, `#sel-conn` a `#chk-reverse` zamrzají na výchozí hodnotě po automatických přechodech scénářů (`F-03`). |
| **6** | **Závislosti, bezpečnost a produkční bundle** | `PASS` | `REPRODUKOVÁNO`: `npm audit` = `0` zranitelností (prod i dev); `npm test`, `npx tsc --noEmit` i `npm run build` skončily s kódem `0`; JS bundle `772,89 kB` raw / `196,77 kB` gzip je pod varovným prahem; žádný únik dev závislostí do `dist/`. |
| **7** | **Terminologie a didaktická přesnost pro SPŠE** | `PASS WITH WARNINGS` | `DOLOŽENO KÓDEM` (`NEOVĚŘENO` vůči plnému textu placené normy ČSN EN IEC 60034): SI základ i provozní převody (`min⁻¹`, `Nm`, `kW`, `kJ`, `%`, desetinná čárka) jsou správné. Zjištěny drobné vady: řádek `P_2_shaft` zobrazuje výkon zátěže místo hřídelového výkonu motoru $P_2$ (`F-05`) a karta kostry statoru vypisuje anglický enum `operatingMode` (`F-09`). |

---

## 3. Výsledky nezávislého `/tmp` přepočtu fyziky a 5 mutačních testů

### 3.1 Nezávislý přepočet rovnic z `docs/physics.md` proti `MotorSimulator` (`REPRODUKOVÁNO`)

Kontrolní skript v `/tmp/motor-audit-fe4a3011/audit_independent_physics.ts` implementoval komplexní aritmetiku T-schématu, skinefekt, mechanické ztráty, zákon `U/f` s pásmem `0,05–0,5 Hz` a uzavřený vztah `DC_INJECTION` od nuly podle `docs/physics.md` bez importu `equivalentCircuit.ts` a porovnal výstupy s `MotorSimulator.getTelemetry()`:

1. **Jmenovitý bod (`400 V`, `D`, `50 Hz`, `n_N = 1460 min⁻¹`, `ω_N = 152,890842 rad/s`):**
   - `I_line = 7,911659 A` (`+0,148 %` vůči `7,9 A`), `P_1 = 4501,346931 W`, `ΔP_Cu1 = 239,056650 W`, `ΔP_Fe = 97,140466 W`, `P_δ = 4165,149815 W`, `ΔP_Cu2 = 111,070662 W`, `P_mech = 4054,079154 W`, `ΔP_mech,loss = 60,000000 W`, `P_mech,net = 3994,079154 W`.
   - `M_e = 26,516167 Nm`, `M_shaft = 26,123730 Nm` (`-0,148 %` vůči `P_N / ω_N = 26,1625 Nm`, `-0,291 %` vůči štítkovým `26,2 Nm`), `cos φ = 0,821210`, `η = 88,7308 %`.
   - Reziduum okamžité výkonové bilance `P_1 − (ΔP_Cu1 + ΔP_Fe + ΔP_Cu2 + P_mech)` = **`0,000000 W`**.
   - Maximální absolutní odchylka všech veličin mezi `MotorSimulator` a nezávislou implementací = **`9,094947 · 10⁻¹³`** (strojová přesnost `float64`).
2. **Exaktní poměr `1/3` při přepnutí `D → Y` (`400 V / 50 Hz`, shodný skluz):**
   - Poměry `Y / D` pro `I_line`, `P_1`, `M_e`, `ΔP_Cu1`, `ΔP_Fe`, `P_δ` a `ΔP_Cu2` mají maximální odchylku od `1/3` rovnu **`1,665335 · 10⁻¹⁶`** (`≤ 1 ULP`), `U_winding` klesá z `400,000 V` na `230,940 V` (`400 / √3`).
3. **Skalární zákon `U/f` a útlum u nulové frekvence (`n = 0 min⁻¹`, `U_boost = 12 V`):**
   - `0,040 Hz`: `U_line = 0 V`, `M_e = 0 Nm`, `s = null` (odpojeno pod prahem `0,05 Hz`).
   - `0,050 Hz`: `U_line = 0 V`, `M_e = 0 Nm`, `s = 1` (spojité napojení bez skoku momentu).
   - `0,150 Hz`: `U_line = 2,925333 V`, `M_e = 0,385904 Nm`; `0,275 Hz`: `U_line = 7,067000 V`, `M_e = 3,191818 Nm`; `0,500 Hz`: `U_line = 15,880000 V`, `M_e = 16,966076 Nm`.
   - `25 Hz`: `U_line = 206,000000 V`, `M_e = 59,385579 Nm`; `50 Hz`: `U_line = 400,000000 V`, `M_e = 65,499999 Nm`; `80 Hz` (odbuzování): `U_line = 400,000000 V`, `M_e = 25,876826 Nm`. Rozdíl oproti nezávislému přepočtu ve všech 8 bodech: **`0,00`**.
4. **Znaménka v rekuperaci a protiproudu (pro oba sledy fází `+1` a `−1`):**
   - Rekuperace `+1` při `+1540 min⁻¹`: `s = −0,0267`, `M_e = −30,572 Nm`, `P_1 = −4430,82 W`, `ΔP_Cu2 = +128,06 W`, `P_mech = −4930,37 W`, `cos φ = −0,7759`, `η = null`, `REGEN_BRAKING`.
   - Těsně nad synchronismem `+1` při `+1501 min⁻¹`: `s = −0,0007`, `M_e = −0,791 Nm` (brzdí), ale `P_1 = +34,05 W > 0` (krytí vlastních ztrát statoru ze sítě), `cos φ = +0,0131`, `η = null`.
   - Rekuperace `−1` při `−1540 min⁻¹`: `s = −0,0267`, `M_e = +30,572 Nm` (působí proti záporným otáčkám), `P_1 = −4430,82 W`, `cos φ = −0,7759`, `REGEN_BRAKING`.
   - Protiproud `+1` při `−500 min⁻¹` (`s = 1,3333`, `M_e = +60,877 Nm`) i `−1` při `+1460 min⁻¹` (`s = 1,9733`, `M_e = −55,142 Nm`): v obou případech `P_1 > 0`, `ΔP_Cu2 = s P_δ > 0`, `P_mech < 0`, `η = null`, `PLUGGING_BRAKING`, výkonová bilance `< 3,7 · 10⁻¹² W`.
5. **Model `DC_INJECTION` (`I_DC = 12 A`, `n = 1460 min⁻¹`) v `D` i `Y`:**
   - `D` (`k_conn = 1`): `U_DC = 30,5531 V`, `U_winding = 30,5531 V`, `I_winding = 8,0000 A`, `M_e = −2,229526 Nm`, `P_1 = ΔP_Cu1 = 366,6376 W`, `ΔP_Cu2 = −P_mech = 340,8742 W`.
   - `Y` (`k_conn = 3`): `U_DC = 91,6594 V`, `U_winding = 45,8297 V`, `I_winding = 12,0000 A`, `M_e = −6,688579 Nm`, `P_1 = ΔP_Cu1 = 1099,9127 W`, `ΔP_Cu2 = −P_mech = 1022,6225 W`.
   - Poměr `Y / D` pro `M_e`, `U_DC` a `P_1` je exaktně **`3,00000000000000`** (`diff = 0` vůči `docs/physics.md` §6; v `ω_m = 0` platí `M_e = 0 Nm`). Odlišnost u pomocného indikátoru `airGapFluxRatio` je vyčíslena v nálezu `F-06`.
6. **Kvantifikace `float64` po 8 hodinách výuky (`28 800 s` = `57 600 000` kroků RK4 při `dt = 0,5 ms`, `REPRODUKOVÁNO`) a lag spiky prohlížeče (`DOLOŽENO KÓDEM`):**
   - **Úhly `thetaRotorRad`, `thetaFieldRad`:** Nejsou neomezeně rostoucí — na konci každého kroku (`src/physics/MotorSimulator.ts:220-225`) jsou redukovány `wrapAnglePositive` do `[0, 2π)`. Jejich krok přesnosti `float64` zůstává po celých 8 hodin omezen na `ULP(2π) = 2⁻⁵⁰ ≈ 8,8818 · 10⁻¹⁶ rad` (kumulovaný fázový posun synchronního pole po `5,76 · 10⁷` krocích činí `8,95 · 10⁻⁹ rad ≈ 5,1 · 10⁻⁷ °`). Čas `simTimeS = stepIndex * timeStepS` se počítá násobením (`stepIndex = 5,76 · 10⁷ ≪ 2⁵³`), takže netrpí součtovým driftem.
   - **Akumulátory energií `E_*`:** Po 8 hodinách v nominálním chodu dosáhne `E_elec_in = 130 007 150,10 J` (`130,01 MJ`), kde `1 ULP = 2⁻²⁶ J ≈ 1,4901 · 10⁻⁸ J`, zatímco přírůstek na krok `ΔE ≈ 2,25 J` je `1,51 · 10⁸×` větší než `ULP`. Skutečné reziduum mechanické energetické bilance `mechEnergyBalanceResidualJ` činilo: `1,38 · 10⁻⁸ J` (v `1,5 s`), `2,05 · 10⁻⁷ J` (v `60 s`), `−5,18 · 10⁻⁴ J` (v `1 h`) a **`+3,59 · 10⁻³ J`** (v `8 h` při celkové mechanické práci `117,07 MJ`, tj. relativní chyba `3,07 · 10⁻¹¹`). Jev **není chybou**.
   - **Lag spiky prohlížeče (`src/main.ts:81, 86-105`):** Časový přírůstek snímku je shora omezen `Math.min(0.05, ...)` (`50 ms`, max. `100` podkroků po `0,5 ms` při `timeScale ≤ 1`) a pojistkou `maxSubstepsPerFrame = 200` s nulováním přebytku `accumulatorS = 0`. Při zamrznutí panelu nedojde ke spirále smrti ani ke změně kroku RK4; simulace pouze vynechá reálný čas přesahující `50 ms` a plynule naváže. Jev **není chybou**.

### 3.2 Tabulka 5 cílených mutačních testů v `/tmp` (`REPRODUKOVÁNO`)

| ID | Cílový soubor a řádek (`nl -ba`) | Popis mikro-mutace | Výsledek | Zachyceno testem / poznámka |
| --- | --- | --- | --- | --- |
| **M1** | `src/physics/equivalentCircuit.ts:337` | Změna `const lmc = kConn * circuit.lMH;` na `const lmc = circuit.lMH;` v `solveDcInjectionBraking` | **`KILLED`** (`exit 1`) | `tests/motorPhysics.test.ts:480` — porušení poměru `3×` momentu `Y / D` v DC brzdění (`0.6928` místo `< 1e-9`) |
| **M2** | `src/physics/equivalentCircuit.ts:222` | Změna `3 * uGapMag2` na `3.003 * uGapMag2` (`+0,1 %` odchylka ztrát v železe $\Delta P_{\mathrm{Fe}}$) | **`KILLED`** (`exit 1`) | `tests/motorPhysics.test.ts:656` — porušení okamžité výkonové bilance AC `< 1e-6 W` (`0.1153 W`) |
| **M3** | `src/physics/operatingMode.ts:63` | Zrušení výstupní hystereze rekuperace (`slip <= -0.0003` změněno na `slip < -0.001`) | **`KILLED`** (`exit 1`) | `tests/motorPhysics.test.ts:616` — selhání přídržného stavu `REGEN_BRAKING` při `s = -0.0005` |
| **M4** | `src/scene/MotorSceneController.ts:168` | Vložení `new THREE.Vector3()` dovnitř `// @per-frame-begin` v `renderFrame` | **`KILLED`** (`exit 1`) | `tests/sceneBudget.test.ts:124` — zachyceno regulárním výrazem `allocRegex` |
| **M5** | `src/scene/MotorSceneController.ts:168` | Vložení `this.camera.position.clone()` dovnitř `// @per-frame-begin` v `renderFrame` | **`SURVIVED`** (`exit 0`) | Všech `23` testů prošlo — slepé místo `allocRegex` v `tests/sceneBudget.test.ts:99-100` (viz nález `F-04`) |

---

## 4. Potvrzené nálezy (`REPRODUKOVÁNO` nebo `DOLOŽENO KÓDEM`)

Nálezy jsou seřazeny sestupně podle prokázaného a kvantifikovaného dopadu (`0 CRITICAL`, `0 HIGH`, `3 MEDIUM`, `6 LOW`).

---

### `F-01` — `[MEDIUM]` Ruční příkaz `STOP (OPEN)` nebo `DC brzda` je během přechodových fází scénářů `YD_START` a `DC_INJECTION_STOP` přepsán automatem (nechtěné sepnutí pod napětí)

- **Stav důkazu:** `REPRODUKOVÁNO` + `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/physics/scenarios.ts:225-231` (citát řádků `228–231`):
    ```ts
          } else {
            this.ydPendingSwitch = false;
            next = { ...next, k_conn: 1, supplyMode: 'AC' };
          }
    ```
  - `src/physics/scenarios.ts:259-263`:
    ```ts
        if (next.scenarioId === 'DC_INJECTION_STOP' && !this.dcInjected) {
          const dcStep = Math.round(DC_INJECTION_START_AT_S / dt);
          if (stepIndex >= dcStep) {
            this.dcInjected = true;
            next = { ...next, supplyMode: 'DC_INJECTION' };
    ```
  - `src/physics/MotorSimulator.ts:94-98`:
    ```ts
      setConfig(patch: Partial<SimulationConfig>): void {
        this.config = sanitizeSimulationConfig({
          ...this.config,
          ...patch,
        });
    ```
- **Reprodukce a kvantifikovaný dopad:**
  1. **Vstup a postup A (`YD_START`):** `sim.loadScenario('YD_START')`, `sim.advance(1.51)` (10 ms uvnitř 40ms beznapěťové prodlevy, která při Slow-Motion `0,02×` trvá `2,0 s` reálného času), uživatel zadá `sim.setConfig({ supplyMode: 'OPEN' })` (tlačítko `STOP (OPEN)` na 3D VR pultu nebo `Odpojeno` na desktopu), `sim.advance(0.05)`. **Očekáváno:** `supplyMode === 'OPEN'`. **Skutečnost:** `supplyMode === 'AC'`, `connection === 'D'` — motor se po `30 ms` sám připojí na `400 V AC` trojúhelník.
  2. **Vstup a postup B (`YD_START` + `DC brzda`):** Stejný stav v `t = 1,51 s`, uživatel zadá `sim.setConfig({ supplyMode: 'DC_INJECTION' })`. **Očekáváno:** přechod do `DC_INJECTION`. **Skutečnost:** hned v dalším kroku (`0,5 ms`, řádek `226`) je `DC_INJECTION` přepsán na `'OPEN'` a po `30 ms` na `'AC'` (`D`).
  3. **Vstup a postup C (`DC_INJECTION_STOP` + `STOP`):** `sim.loadScenario('DC_INJECTION_STOP')`, `sim.advance(1.0)`, uživatel vypne motor `sim.setConfig({ supplyMode: 'OPEN' })`. **Očekáváno:** motor zůstane `OPEN`. **Skutečnost:** v `t = 2,00 s` automat vnutí `supplyMode = 'DC_INJECTION'` (`12 A`) do odpojeného stroje.
- **Návrh opravy:** V `MotorSimulator.setConfig(patch)` při ruční změně `patch.supplyMode` nebo `patch.k_conn` notifikovat `ScenarioController` (zrušit `ydPendingSwitch = false`, `ydDeadStepsRemaining = 0`, `ydAutoCompleted = true` a u `DC_INJECTION_STOP` provádět přechod v `t = 2,0 s` pouze pokud `next.supplyMode === 'AC'`).

---

### `F-02` — `[MEDIUM]` Volba „Odpojit při průchodu nulou“ (`autoDisconnectAtZeroSpeed`) je nefunkční při jakékoli ruční reverzaci sledu fází na desktopu i 3D VR pultu

- **Stav důkazu:** `REPRODUKOVÁNO` + `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/physics/scenarios.ts:248-252`:
    ```ts
          if (stepIndex >= reverseStep) {
            this.pluggingReversed = true;
            this.pluggingZeroArmed = true;
            next = {
              ...next,
    ```
  - `src/physics/scenarios.ts:294-298`:
    ```ts
        if (
          this.pluggingZeroArmed &&
          next.autoDisconnectAtZeroSpeed &&
          next.supplyMode === 'AC'
        ) {
    ```
- **Reprodukce a kvantifikovaný dopad:**
  - **Vstup a postup:** `sim.loadScenario('DOL_START', { autoDisconnectAtZeroSpeed: true })` (nebo `MANUAL` se zaškrtnutým `#chk-auto-zero`), `sim.advance(2.0)` (`+1460 min⁻¹`), ruční reverzace `sim.setConfig({ phaseSequence: -1 })` (zaškrtávací pole `Reverzace sledu fází (−1)` na desktopu nebo tlačítko `Reverzace` na 3D VR pultu), `sim.advance(3.0)`.
  - **Očekáváno:** Odpojení svorek (`supplyMode === 'OPEN'`, `STOPPED`) při průchodu otáček nulou.
  - **Skutečnost:** `supplyMode === 'AC'`, `n = -1459,87 min⁻¹` (chyba ustálených otáček `1460 min⁻¹`). Příznak `pluggingZeroArmed` se nastavuje výhradně jednorázovým časovačem `PLUGGING_REVERSE` v `t = 2,0 s`, nikoli při změně `phaseSequence` přes `setConfig`, takže uživatelský ovládací prvek `#chk-auto-zero` mimo tento jediný okamžik vůbec nefunguje.
- **Návrh opravy:** V `MotorSimulator.setConfig(patch)` při změně `patch.phaseSequence` (kdy motor běží v protisměru nově nastaveného točivého pole, tj. `omegaM * patch.phaseSequence < -holdingBrakeLockSpeedRadS`) vyzbrojit `scenarioController.armPluggingZeroDisconnect()`, případně vyhodnocovat odpojení při průchodu nulou přímo ze splnění podmínky brzdění protiproudem (`s > 1` na předchozím kroku + průchod nulou).

---

### `F-03` — `[MEDIUM]` Desktopové ovládací prvky (`#sel-supply`, `#sel-conn`, `#chk-reverse`) se nesynchronizují po automatických přechodech scénářů a blokují událost `change`

- **Stav důkazu:** `DOLOŽENO KÓDEM`
- **Dotčené místo (`nl -ba`):** `src/ui/DesktopUiController.ts:431-435`:
  ```ts
      this.partInfoCard.update(telemetry);
      this.modePillEl.textContent = `${OPERATING_MODE_LABELS_CS[telemetry.operatingMode]} (${telemetry.connection})`;
      this.switchYdBtn.disabled = !(telemetry.k_conn === 3 && telemetry.supplyMode === 'AC');

      if (config.sourceProfile === 'VFD_SCALAR_UF' && config.supplyMode === 'AC') {
  ```
- **Kvantifikovaný dopad:** Zatímco 3D VR pult (`src/xr/vrControlConsole.ts:316-359`) vykresluje živý stav `cfg` a `tel` při každém překreslení, desktopová metoda `renderChartsAndHud` (20 Hz) nikdy neaktualizuje `supplySelect.value`, `connectionSelect.value` ani `phaseSeqCheckbox.checked`:
  1. V `YD_START` po `t = 1,54 s` běží motor v `D` (`k_conn = 1`), ale `#sel-conn` trvale zobrazuje `Hvězda Y (k_conn = 3)`.
  2. V `PLUGGING_REVERSE` po `t = 2,0 s` zůstává `#chk-reverse` nezaškrtnutý (ač `phaseSequence === -1`) a po odpojení v nule (`supplyMode === 'OPEN'`) zůstává `#sel-supply` na `AC 3fázové napájení`.
  3. V `DC_INJECTION_STOP` ukazuje `#sel-supply` po celou dobu DC brzdění i po zastavení (`OPEN`) stale `AC 3fázové napájení`. Protože hodnota `<select id="sel-supply">` je již `'AC'`, pokus uživatele znovu spustit motor výběrem `AC 3fázové napájení` nevyvolá DOM událost `change`.
- **Návrh opravy:** V `DesktopUiController.renderChartsAndHud` porovnávat `supplySelect.value !== config.supplyMode`, `connectionSelect.value !== telemetry.connection` a `phaseSeqCheckbox.checked !== (config.phaseSequence === -1)` (pokud daný prvek právě nemá `document.activeElement`) a při změně hodnoty zaktualizovat.

---

### `F-04` — `[LOW]` Alokace ~46 000 krátkodobých objektů/s uvnitř `MotorSimulator.step()` v 72–120 Hz smyčce a neúplné pokrytí alokačního testu v `tests/sceneBudget.test.ts`

- **Stav důkazu:** `REPRODUKOVÁNO` (mutace `M5`) + `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/physics/MotorSimulator.ts:286-288`:
    ```ts
        const omegaM = y[RK4_STATE_INDEX.OMEGA_M]!;
        const elec = evaluateElectricalState(this.preset, this.config, omegaM);
    ```
  - `tests/sceneBudget.test.ts:99-100`:
    ```ts
        const allocRegex =
          /new\s+(?:THREE\.)?(?:Vector2|Vector3|Matrix4|Quaternion|Color|Euler|Raycaster)\s*\(/;
    ```
- **Kvantifikovaný dopad:** V `src/main.ts:98-102` volá animační smyčka `simulator.step()` s krokem `0,5 ms` (`2 000×/s` při `timeScale = 1`, tj. `22–28×` za snímek na 72–90 Hz). Jedno volání `step()` alokuje v `onStepStart` (`sanitizeSimulationConfig`), 6 voláních `evaluateElectricalState` (`computeSkinAdjustedRotorParams` + `solveAcEquivalentCircuit` + návratová obálka), `classifyOperatingMode` a `buildTelemetry` celkem `~23` krátkodobých objektů a polí (`~46 000` alokací/s ≈ `6,4 MB/s` v young-gen haldě V8). Mutační test `M5` navíc potvrdil, že statický test v `tests/sceneBudget.test.ts` propustí `.clone()`, rozbalování `{ ... }` / `[...]` i volání do `src/physics/*`.
- **Návrh opravy:** V `evaluateElectricalState` a `solveAcEquivalentCircuit` zapisovat mezivýsledky v horké cestě `computeDerivatives` do předalokované mutovatelné struktury (podobně jako `Rk4Integrator` používá předalokované `Float64Array`), v `ScenarioController.onStepStart` volat `sanitizeSimulationConfig` pouze při skutečné změně konfigurace a v `tests/sceneBudget.test.ts` rozšířit `allocRegex` o `\.clone\s*\(`, `\.slice\s*\(`, `\.map\s*\(`, `\.filter\s*\(`.

---

### `F-05` — `[LOW]` Didaktická záměna označení hřídelového výkonu motoru $P_2$ (`P_2_shaft`) za výkon odebíraný zátěží $P_{\mathrm{load}}$ v přechodových dějích a doběhu

- **Stav důkazu:** `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/ui/partInfoCard.ts:66-68`:
    ```ts
            { label: 'Moment na hřídeli M_shaft', value: `${formatCz(t.shaftTorqueNm, 2)} Nm` },
            { label: 'Zátěžný moment M_load', value: `${formatCz(t.loadTorqueNm, 2)} Nm` },
            { label: 'Výkon na hřídeli P_2_shaft', value: `${formatCz(wattsToKw(t.shaftLoadPowerW), 3)} kW` },
    ```
  - `src/ui/telemetryTable.ts:55-56` a `119-120`:
    ```ts
        this.setVal('pMechNet', formatCz(wattsToKw(t.netMechanicalPowerW), 3));
        this.setVal('p2Shaft', formatCz(wattsToKw(t.shaftLoadPowerW), 3));
    ```
- **Kvantifikovaný dopad:** V ustáleném stavu ($\mathrm{d}\omega_m/\mathrm{d}t = 0$) je odchylka `0 W`. Při volném doběhu (`OPEN`) z `1460 min⁻¹` s ventilátorovou zátěží `26,2 Nm` však karta dílu `Hřídel rotoru s perem` i tabulka ukazují `Výkon na hřídeli P_2_shaft = +4,006 kW` (`loadTorqueNm * omegaM`), přestože je motor odpojen od sítě a jeho skutečný mechanický výkon na hřídeli je `-0,060 kW` (`netMechanicalPowerW`, ze kterého se počítá účinnost $\eta = P_2 / P_1$). Ve středoškolské terminologii SPŠE i ČSN EN IEC 60034 označuje $P_2$ užitečný mechanický výkon odevzdávaný hřídelí motoru (`netMechanicalPowerW`), nikoli výkon zátěže brzdící setrvačník.
- **Návrh opravy:** Přejmenovat `P_mech_net` na `P_2 (užitečný výkon hřídele)` (`netMechanicalPowerW`) a `t.shaftLoadPowerW` označit jednoznačně jako `P_load (výkon zátěže)` jak v `telemetryTable.ts`, tak v `partInfoCard.ts`.

---

### `F-06` — `[LOW]` Indikátor relativního toku `airGapFluxRatio` v režimu `DC_INJECTION` zanedbává demagnetizační stínění klece rotoru za otáčení

- **Stav důkazu:** `REPRODUKOVÁNO` + `DOLOŽENO KÓDEM`
- **Dotčené místo (`nl -ba`):** `src/physics/equivalentCircuit.ts:359-362`:
  ```ts
    const airGapFluxRatio =
      (Math.sqrt(3 / kConn) * lmc * i1Eq * 2 * Math.PI * nameplate.ratedFrequencyHz) /
      nameplate.ratedLineVoltageV;
  ```
- **Reprodukce a kvantifikovaný dopad:** Nemá žádný dopad na moment, proudy, ztráty ani integraci RK4 (`0 %` odchylka v dynamice, kde rovnice momentu na řádku `347` reakci klece plně zahrnuje). Ovlivňuje pouze procentuální údaj na kartách `stator_core` a `rotor_assembly` a 3D šipku (vizuálně oříznutou na `1,25`). Při `I_DC = 12 A` a `n = 1460 min⁻¹` vrací statický vzorec `260,3 %` (`D`) a `450,9 %` (`Y`), zatímco ze stejného lineárního T-schématu plyne po započtení proudového děliče magnetizační větve $\lvert\underline{I}_m/\underline{I}_{1\mathrm{eq}}\rvert = \sqrt{R_{2c}'^2 + (\omega_e L_{2c}')^2}/\sqrt{R_{2c}'^2 + (\omega_e(L_{mc}+L_{2c}'))^2}$ skutečný tok ve vzduchové mezeře `14,8 %` (`D`) a `25,7 %` (`Y`) (`17,5×` nadhodnocení za jmenovitých otáček).
- **Návrh opravy:** Vynásobit `airGapFluxRatio` v `solveDcInjectionBraking` činitelem stínění `Math.hypot(r2c, omegaE * l2c) / Math.sqrt(denom)` (v `ω_m = 0` je roven `1`, za otáčení plynule klesá v souladu s T-schématem).

---

### `F-07` — `[LOW]` Chybějící přepočet rozměrů plátna a `camera.aspect` po ukončení relace WebXR (`Desktop → VR → Desktop`)

- **Stav důkazu:** `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/main.ts:72-76`:
    ```ts
      onSessionEnd: () => {
        xrRig.onSessionEnd();
        ui.syncControlsFromSimulator();
        ui.setExplodeDisplay(sceneController.getExplodeTarget() * 100);
      },
    ```
  - `src/scene/MotorSceneController.ts:188-191`:
    ```ts
      resize(): void {
        if (this.renderer.xr.isPresenting) {
          return;
        }
    ```
- **Kvantifikovaný dopad:** Transformace `motorRoot`, viditelnost stolu a `OrbitControls` se při `Desktop → VR → Desktop` obnovují korektně a `shadowMap.enabled` zůstává `false`. Pokud se však rozměry kontejneru `#three-viewport` změní během aktivní relace VR, `MotorSceneController.resize()` událost přeskočí (`isPresenting === true`). Při ukončení relace navíc `XrSessionManager` registruje `session.addEventListener('end', ...)` (`src/xr/xrSessionManager.ts:107`) dříve než `renderer.xr.setSession(session)`, takže jeho `onSessionEnd` proběhne ještě při `isPresenting === true` a Three.js `WebXRManager.onSessionEnd` následně nastaví před-VR velikost `currentSize` bez aktualizace `camera.aspect`, dokud nedojde k novému `window` `resize`.
- **Návrh opravy:** Naslouchat události `renderer.xr.addEventListener('sessionend', ...)` (kdy je již `renderer.xr.isPresenting === false`) a zavolat v ní `sceneController.resize()` (s odpovídajícím `removeEventListener` v `dispose()`).

---

### `F-08` — `[LOW]` Neodpojené instance `ResizeObserver` a chybějící `dispose()` ve vrstvě `src/ui/*`

- **Stav důkazu:** `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/ui/oscilloscopePanel.ts:38-42`:
    ```ts
        if (typeof ResizeObserver !== 'undefined') {
          new ResizeObserver(() => {
            this.needsResize = true;
          }).observe(canvas);
        }
    ```
  - `src/ui/staticCharacteristicChart.ts:42-46`:
    ```ts
        if (typeof ResizeObserver !== 'undefined') {
          new ResizeObserver(() => {
            this.needsResize = true;
          }).observe(canvas);
        }
    ```
- **Kvantifikovaný dopad:** Za běžného provozu samostatné stránky nevzniká žádný průběžný únik paměti (`0 B/s`). Při opakovaném připojení/odpojení UI v rámci SPA nebo testů však obě anonymní instance `ResizeObserver` nemají uloženou referenci pro `.disconnect()` a `DesktopUiController` neposkytuje `dispose()` (v `src/main.ts:126-131` se uvolňují pouze `xrSession`, `xrRig`, `vrConsole` a `sceneController`), čímž v paměti zůstávají reference na plátna a kruhový buffer `1 000` vzorků osciloskopu + `240` bodů charakteristiky (řádově desítky kB na instanci).
- **Návrh opravy:** Uložit `private readonly resizeObserver: ResizeObserver | null` v `OscilloscopePanel` a `StaticCharacteristicChart`, přidat jim metodu `dispose()` volající `this.resizeObserver?.disconnect()` a provolat ji z nové metody `DesktopUiController.dispose()` v `pagehide`.

---

### `F-09` — `[LOW]` Nepřeložený anglický identifikátor `operatingMode` v kartě `stator_frame` a drobné terminologické nepřesnosti v kartách dílů

- **Stav důkazu:** `DOLOŽENO KÓDEM`
- **Dotčená místa (`nl -ba`):**
  - `src/ui/partInfoCard.ts:17-20`:
    ```ts
            { label: 'Celkové ztráty ΔP_celk', value: `${formatCz(t.totalLossW, 1)} W` },
            { label: 'Reakční moment M_shaft', value: `${formatCz(t.shaftTorqueNm, 2)} Nm` },
            { label: 'Stav stroje', value: t.operatingMode },
          ];
    ```
  - `src/ui/partInfoCard.ts:37-40`:
    ```ts
            {
              label: 'Relativní tok ve mezeře',
              value: `${formatCz(ratioToPercent(t.airGapFluxRatio), 1)} %`,
            },
    ```
  - `src/scene/motorPartsCatalog.ts:154-156`:
    ```ts
        czechName: 'Kryt ventilátoru',
        assemblyLabel: 'Ochranný a směrový kryt (IP20)',
        material: 'Hlubokotažný lakovaný ocelový plech s ochrannou mřížkou',
    ```
- **Kvantifikovaný dopad:** Pouze prezentační a didaktický dopad: (1) karta `Kostra statoru` vypisuje syrový enum `MOTORING` / `STOPPED` místo českého `OPERATING_MODE_LABELS_CS[t.operatingMode]`; (2) u `stator_core` je nespisovná vokalizace předložky `ve mezeře` místo `v mezeře`; (3) u `fan_cover` může štítek `(IP20)` vést žáky SPŠE k záměně ochrany mřížky sání proti dotyku prstem (`IP2X`) s celkovým stupněm krytí uzavřeného motoru `1LE1003` (`IP55` dle ČSN EN 60034-5).
- **Návrh opravy:** V `partInfoCard.ts:19` použít `OPERATING_MODE_LABELS_CS[t.operatingMode]`, na řádku `38` opravit text na `'Relativní tok v mezeře'` a v `motorPartsCatalog.ts:155` upřesnit text na `'Ochranný a směrový kryt ventilátoru (mřížka IP2X, motor IP55)'`.

---

## 5. Otevřené otázky a hypotézy (nepotvrzená podezření)

1. **`H-01` — Reálný dopad GC pauz z `MotorSimulator.step()` na 90/120 Hz snímkování na Meta Quest 3 (`NEOVĚŘENO`):** Ač je objem alokací v `step()` vyčíslen na `~6,4 MB/s` (`F-04`), moderní generace V8 Scavenger v Chromium / Meta Quest Browseru uvolňuje nursery objekty v časech sub-milisekundových. Zda tyto alokace způsobí měřitelný výpadek snímku (`> 8,33 ms` při 120 Hz) na mobilním čipu Snapdragon XR2 Gen 2, je nepotvrzená hypotéza vyžadující profilaci přímo v headsetu.
2. **`H-02` — Velikost runtime validátoru `zod@^4.3.6` v produkčním bundlu:** Klientský bundle (`196,77 kB` gzip) bez problémů splňuje rozpočet `< 300 kB` gzip, obsahuje však kromě `safeParse` i interní moduly JSON Schema konvertoru knihovny Zod 4. Přechod na `zod/mini` (nebo lehkou typovou stráž bez schématového generátoru) by pravděpodobně snížil JS bundle o dalších ~15–25 kB gzip.
3. **`H-03` — Asymetrie stykačové prodlevy při ručním přepnutí `D → Y` za chodu:** Přechod `Y → D` přes `requestYdSwitch()` vkládá 40ms prodlevu `OPEN`, zatímco opačný ruční přechod `D → Y` (`vrControlConsole.ts:269`, `DesktopUiController.ts:549`) mění `k_conn` skokově v jednom kroku. V kvazistacionárním modelu to nezpůsobuje numerickou chybu, z hlediska didaktiky stykačových kombinací jde o otevřenou návrhovou otázku.

---

## 6. Co nebylo ověřeno (vyžaduje fyzický Meta Quest 3 / externí podklady)

1. **Formální článková shoda s plným textem norem řady ČSN EN IEC 60034 (`NEOVĚŘENO`):** Plné znění placených norem ČSN EN IEC 60034-1, 60034-2-1, 60034-5, 60034-8 a 60034-28 ani originální tovární měřicí protokol Siemens pro kus `1LE1003-1BB22-2AA4` nejsou součástí repozitáře (preset explicitně uvádí `"source": "reference-dataset-spse"`). Ověřena byla fyzikální a matematická správnost T-schématu a česká odborná terminologie SPŠE, nikoli formální certifikační shoda s konkrétními články norem.
2. **Běh WebXR na fyzickém headsetu Meta Quest 3 (`NEOVĚŘENO — vyžaduje fyzický Meta Quest 3`):**

### Kontrolní seznam pro ověření přímo v brýlích Meta Quest 3
- [ ] Ověřit navázání HTTPS spojení v **Meta Quest Browseru** (přes LAN Wi-Fi i `adb reverse tcp:5173 tcp:5173`) a bezchybný vstup do `immersive-vr` s referenčním prostorem `local-floor`.
- [ ] Změřit pomocí OVR Metrics Tool / Chrome DevTools (`chrome://inspect`) stabilitu snímkové frekvence **72 / 90 / 120 Hz** a časy GC při `100 %` rozloženém motoru se zapnutým polem $\vec{B}_s$, šipkami výkonu a aktivním 3D VR pultem.
- [ ] Ověřit ergonomii umístění motoru (`[0, 1.05, -0.8] m`) a sklonu 3D VR pultu (`[0, 0.95, -0.42] m`, `-0.65 rad`) v sedě i ve stoje a čitelnost písma `CanvasTexture` (`1024×640`) s aktivní foveací `setFoveation(1.0)`.
- [ ] Otestovat v reálném **Hand Trackingu** hysterezi gesta *pinch* (`20 mm` sepnutí / `32 mm` uvolnění), tažení posuvníků na 3D pultu, obouruční škálování `0,25×–3,5×` a plynulé navázání při zakrytí jedné ruky druhou rukou nebo tělem motoru.
- [ ] Otestovat opakovaný přechod **Desktop → VR → Desktop** (tlačítkem `Ukončit VR` i systémovým tlačítkem Meta na ovladači Touch Plus) a zkontrolovat správný poměr stran `PerspectiveCamera` a citlivost `OrbitControls`.

---

## 7. Prioritizované doporučené kroky (pouze pro prokázané nálezy)

1. **Opravit stavovou autoritu ručních zásahů v `ScenarioController` (`F-01`, `F-02` — priorita 1, `MEDIUM`):**
   - Při ruční změně `supplyMode` nebo `k_conn` v `MotorSimulator.setConfig` zrušit čekající přechod `ydPendingSwitch` a v `DC_INJECTION_STOP` spouštět automatické DC brzdění v `t = 2,0 s` pouze tehdy, je-li motor stále v `AC`.
   - Při ruční změně `phaseSequence` za chodu motoru vyzbrojit `pluggingZeroArmed`, aby volba `Odpojit při průchodu nulou` fungovala ve všech režimech i z 3D VR pultu.
2. **Synchronizovat desktopové `<select>` a `<input type="checkbox">` v `DesktopUiController.renderChartsAndHud` (`F-03` — priorita 2, `MEDIUM`):**
   - Při 20Hz obnově HUD promítat automatické změny `supplyMode`, `connection` a `phaseSequence` do `#sel-supply`, `#sel-conn` a `#chk-reverse`.
3. **Odstranit alokace v `MotorSimulator.step()` a zpřísnit `allocRegex` (`F-04` — priorita 3, `LOW`):**
   - Použít předalokovaný výstupní objekt pro `evaluateElectricalState` uvnitř 4 podkroků RK4 a rozšířit `tests/sceneBudget.test.ts` o detekci `.clone()`, `.slice()`, `.map()` a `.filter()`.
4. **Sjednotit didaktické popisky výkonu hřídele, DC toku a karet dílů (`F-05`, `F-06`, `F-09` — priorita 4, `LOW`):**
   - Označit `netMechanicalPowerW` jako $P_2$ (výkon na hřídeli motoru) a `shaftLoadPowerW` jako $P_{\mathrm{load}}$ (výkon zátěže), započítat činitel stínění klece do `airGapFluxRatio` v `DC_INJECTION` a v `partInfoCard.ts` přeložit `operatingMode` přes `OPERATING_MODE_LABELS_CS`.
5. **Doplnit `resize()` na `xr.addEventListener('sessionend')` a `ResizeObserver.disconnect()` v UI (`F-07`, `F-08` — priorita 5, `LOW`):**
   - Zavolat `sceneController.resize()` po skončení XR prezentace a doplnit `dispose()` pro `OscilloscopePanel`, `StaticCharacteristicChart` a `DesktopUiController`.
