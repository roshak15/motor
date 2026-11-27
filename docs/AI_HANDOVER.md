# AI Handover — Master Context (`motor-sim`)

> Kompaktní předávací dokument („Master Context“) určený k nahrání do nové AI konverzace pro okamžité pochopení celého projektu bez nutnosti číst zdrojové kódy.

---

## 1. Vizitka projektu, tech stack a příkazy

- **Projekt:** Interaktivní 3D a WebXR simulace 3fázového asynchronního motoru s kotvou nakrátko pro výuku na SPŠE (v souladu s řadou norem **ČSN EN IEC 60034**).
- **Referenční motor:** Siemens SIMOTICS GP 1LE1003-1BB22-2AA4 (`4,0 kW`, `400 V Δ / 690 V Y`, `50 Hz`, `p = 2`, `n_N = 1460 min⁻¹`, `I_1N = 7,9 A`, `M_2N = 26,2 Nm`, `η_N = 88,6 %`, `cos φ_N = 0,82`, `J_motor = 0,011 kg·m²`, zdroj `"reference-dataset-spse"`).
- **Tech stack:**
  - Jazyk: TypeScript `^5.9.3` (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`).
  - Build & Dev: Vite `^8.4.0` + `@vitejs/plugin-basic-ssl` (lokální HTTPS pro WebXR).
  - 3D & WebXR: Three.js `^0.187.0` (`WebGLRenderer`, `RoomEnvironment`, `OrbitControls`, `WebXRManager`).
  - Validace & Testy: Zod `^4.3.6`, Vitest `^4.1.0`, `tsx` `^4.21.0`, Node.js `>= 20` (ověřeno na `v26.4.0`).
- **Stav `HEAD`:** `12ea0c7` — po dokončení obou nezávislých auditů a delta reauditu ve stavu **`READY`**.

| Příkaz | Účel |
| --- | --- |
| `npm run dev -- --host` | Lokální HTTPS dev server (`https://localhost:5173` i LAN IP pro Meta Quest 3). |
| `npm test` | Spustí všech 5 testovacích sad Vitest (`44` testů). |
| `npx tsc --noEmit` | Přísná typová kontrola TypeScriptu (`0` chyb). |
| `npm run build` | Produkční sestavení do `dist/` (pouze aplikační kód, `three` a `zod`, bez dev balíčků). |
| `npm run calibrate` | Spustí `npx tsx scripts/calibratePreset.ts` (deterministická kalibrace T-schématu). |
| `adb reverse tcp:5173 tcp:5173` | USB tunelování portu pro Meta Quest 3 na `https://localhost:5173`. |

---

## 2. Kompletní strom souborů (`src/`, `tests/`, `scripts/`, `docs/`)

### Kořen a dokumentace (`docs/`, `scripts/`)
- `LICENSE` — MIT licence pro zdrojový kód (výukové materiály pod CC BY-SA 4.0).
- `GEMINI.md` — trvalá pravidla pro AI agenty při budoucích úpravách.
- `README.md` — uživatelský přehled, spuštění, připojení Meta Quest 3 a rozcestník dokumentace.
- `docs/AI_HANDOVER.md` — tento předávací master context.
- `docs/ARCHITECTURE.md` — technická dokumentace vrstev, datového toku, 3D hierarchie a WebXR.
- `docs/METODIKA_SPSE.md` — laboratorní metodika a pracovní list pro 3.–4. ročník SPŠE (45 / 90 min).
- `docs/physics.md` — matematické odvození T-schématu, skinefektu, `U/f`, DC brzdění a RK4.
- `docs/AUDIT_REPORT.md` — 1. nezávislý technický, fyzikální a WebXR audit (`F-01`..`F-09`).
- `docs/PHYSICS_AND_TEXT_AUDIT.md` — 2. nezávislý audit fyziky (Python verifikace) a české terminologie.
- `scripts/calibratePreset.ts` — offline deterministický kalibrátor T-schématu (48 Haltonových bodů + Nelder–Mead).

### Kontrakty a vstupní bod (`src/contracts/`, `src/main.ts`)
- `src/main.ts` — bootstrap aplikace, pevný časový akumulátor RK4, XR smyčka a `bindPageHideCleanup` (`bfcache`).
- `src/contracts/MotorState.ts` — sdílené TypeScript typy, `k_conn`, 9prvkový RK4 vektor a SI jednotky bez závislostí.

### Fyzikální jádro (`src/physics/`)
- `src/physics/index.ts` — veřejné exporty fyzikální vrstvy.
- `src/physics/constants.ts` — fyzikální konstanty, meze kalibrace, jmenovité cíle referenčního motoru.
- `src/physics/equivalentCircuit.ts` — jednofázový AC T-solver, skinefekt rotoru, `U/f` s útlumem `< 0,5 Hz`, DC brzdění.
- `src/physics/operatingMode.ts` — deterministický klasifikátor 7 provozních režimů s hysterezí.
- `src/physics/loadProfiles.ts` — 4 profily zátěže (`CONSTANT_PASSIVE`, `LINEAR_VISCOUS`, `QUADRATIC_FAN`, `ACTIVE_HOIST`).
- `src/physics/rk4Integrator.ts` — bez-alokační 4řádový RK4 integrátor nad `Float64Array(9)`.
- `src/physics/scenarios.ts` — 5 výukových scénářů + `MANUAL` a priorita ručních zásahů (`F-01`, `F-02`).
- `src/physics/MotorSimulator.ts` — hlavní stavový automat, krokování, energetická bilance a telemetrie.
- `src/physics/presetSchema.ts` — Zod validace presetů včetně kontroly účinnosti štítku (`|η_implied − η_N| > 0,015`).
- `src/physics/presetLoader.ts` — registr `PRESET_REGISTRY` a načítání validovaných JSON presetů.
- `src/physics/presets/siemens-1le1003-4kw.json` — kalibrovaný referenční dataset motoru 4 kW.

### 3D scéna (`src/scene/`)
- `src/scene/index.ts` — veřejné exporty 3D scény.
- `src/scene/MotorSceneController.ts` — `WebGLRenderer`, `RoomEnvironment` PBR, `OrbitControls`, raycast, `sessionend` resize.
- `src/scene/motorGeometryBuilder.ts` — procedurální 3D model (`offsetGroup -> spinGroup -> mesh`), 5stupňová hřídel.
- `src/scene/motorPartsCatalog.ts` — katalog 13 vybratelných dílů (12 konstrukčních celků) v češtině.
- `src/scene/magneticFieldVisual.ts` — 3D vektor a prstenec točivého/stojícího magnetického pole $\vec{B}_s$.
- `src/scene/powerFlowArrows.ts` — 3D šipky toku výkonu ($P_1$, $P_\delta$, $P_2$) včetně režimu rekuperace.
- `src/scene/labWorkbench.ts` — laboratorní stůl pod motorem (automaticky skrytý ve VR).
- `src/scene/sceneAudit.ts` — počítadlo draw calls a trojúhelníků pro rozpočet Meta Quest 3.

### Desktopové UI (`src/ui/`)
- `src/ui/index.ts` — veřejné exporty UI vrstvy.
- `src/ui/styles.css` — tmavý laboratorní layout, responzivní mřížka a styly karet.
- `src/ui/labelsCs.ts` — jediný zdroj pravdy pro české popisky režimů, scénářů a tooltipy výkonů/momentů.
- `src/ui/formatters.ts` — převody SI → provozní jednotky, typografický minus (`−`), pevné mezery (`\u00A0`).
- `src/ui/DesktopUiController.ts` — ovládací panel, `LiveControlSynchronizer` a správa DOM listenerů s `dispose()`.
- `src/ui/telemetryTable.ts` — živá měřicí tabulka (výkony, momenty, ztráty, energie).
- `src/ui/partInfoCard.ts` — informační karta vybraného 3D dílu s živými veličinami.
- `src/ui/staticCharacteristicChart.ts` — 3kvadrantový graf $M_e(n)$, $I_{\mathrm{line}}(n)$, $M_{\mathrm{zát}}(n)$ s pracovním bodem.
- `src/ui/oscilloscopePanel.ts` — 10s osciloskop ($\omega_m$, $M_e$, $I_{\mathrm{line}}$, $P_1$) s kruhovým bufferem `1 000` vzorků.
- `src/ui/stroboscopeDetector.ts` — detektor stroboskopického aliasingu na displeji.

### WebXR vrstva (`src/xr/`)
- `src/xr/index.ts` — veřejné exporty WebXR vrstvy.
- `src/xr/xrSessionManager.ts` — vstup/výstup `immersive-vr`, `hand-tracking`, `foveation = 1.0`, tichý fallback na desktopu.
- `src/xr/XrRigController.ts` — paprsky rukou/ovladačů, `PinchDetector`, integrace `GrabScaleController`.
- `src/xr/xrGrabScaleController.ts` — 1ruční 6DoF uchopení, 2ruční škálování `0,25×–3,5×`, bezskokový re-anchoring.
- `src/xr/vrControlConsole.ts` — 3D VR pult (`CanvasTexture` `1024×640`, throttle `12 Hz`).

### Testovací sady (`tests/` — 5 sad, celkem 44 testů)
- `tests/motorPhysics.test.ts` — **26 testů:** T-schéma, Y/D `1/3`, `U/f` do `80 Hz`, 3 brzdy, RK4 4. řádu, regrese `F-01`, `F-02`, `F-06`.
- `tests/desktopUiSync.test.ts` — **5 testů:** `LiveControlSynchronizer` při automatických přechodech a focus/blur guard (`F-03`).
- `tests/lifecycleCleanup.test.ts` — **4 testy:** XR `sessionend` resize, `ResizeObserver.disconnect()`, cleanup listenerů, `bfcache` (`F-07`, `F-08`).
- `tests/sceneBudget.test.ts` — **4 testy:** rozpočet `< 150` draw calls / `< 400k` trojúhelníků, zero-alloc `@per-frame`, `PinchDetector` a `GrabScaleController`.
- `tests/terminologyAndUiText.test.ts` — **5 testů:** česká terminologie SPŠE, rozlišení $P_2$ vs. $P_{\mathrm{zát}}$, typografie (`F-05`, `F-09`).

---

## 3. Klíčové kontrakty (`src/contracts/MotorState.ts`)

1. **Základní SI jednotky v jádru:** `src/contracts/` a `src/physics/` pracují výhradně v `rad/s`, `rad`, `Nm`, `W`, `V`, `A`, `Hz`, `J`, `s`, `kg·m²`, `Ω`, `H`. Převody (`min⁻¹`, `kW`, `kJ`, `%`) jsou pouze v `src/ui/` (a přes `formatters.ts` na VR pultu).
2. **Konvence zapojení `k_conn: 1 | 3`:** parametry T-schématu v presetu jsou vztaženy na ekvivalentní hvězdu při jmenovitém zapojení `D` (`k_conn = 1`). Zapojení `Y` (`k_conn = 3`) násobí impedanci ekvivalentní hvězdy $3\times$: v AC režimu klesá $I_{\mathrm{line}}$, $P_1$ i $M_e$ přesně na $1/3$, v `DC_INJECTION` při shodném $I_{\mathrm{DC}}$ roste moment $3\times$.
3. **9prvkový RK4 vektor (`dt = 0,5 ms`):**
   `[omegaMechRadS, thetaRotorRad, thetaFieldRad, energyElecInJ, energyRegenOutJ, energyBrakeResistorJ, energyMechJ, energyMechLossJ, energyMechLoadJ]`.
   Úhly `thetaRotorRad` a `thetaFieldRad` se po každém kroku redukují do $[0, 2\pi)$ pro zachování přesnosti `float64` i po 8 hodinách běhu (`5,76 · 10⁷` kroků).
4. **Význam `null` v `MotorTelemetryState`:** nedefinované veličiny (`syncSpeedRadS`, `slip`, `powerFactor`, `efficiency`) jsou v režimech `OPEN`, `DC_INJECTION` nebo AC s `f_1 < 0,05 Hz` (u `efficiency` také při $P_1 \le 0$ nebo $P_{\mathrm{mech,net}} \le 0$) striktně `null` — nikdy `NaN` ani skrytá `0`.

| Režim napájení | `syncSpeedRadS` | `slip` | `powerFactor` | `efficiency` |
| --- | --- | --- | --- | --- |
| `OPEN` nebo `f_1 < 0,05 Hz` | `null` | `null` | `null` | `null` |
| `DC_INJECTION` | `null` | `null` | `null` | `null` |
| `AC` (`f_1 ≥ 0,05 Hz`, $P_1 > 0$, $P_{\mathrm{mech,net}} > 0$) | $\pm 2\pi f_1 / p$ | $s \in \mathbb{R}$ | $\cos\varphi \in [-1, 1]$ | $P_{\mathrm{mech,net}} / P_1$ |
| `AC` (rekuperace / brzda, $P_1 \le 0$ nebo $P_{\mathrm{mech,net}} \le 0$) | $\pm 2\pi f_1 / p$ | $s \in \mathbb{R}$ | $\cos\varphi \in [-1, 1]$ | `null` |

5. **`LiveControlSynchronizer` a `src/ui/labelsCs.ts`:** `LiveControlSynchronizer` v `DesktopUiController.ts` udržuje shodu DOM prvků se stavem simulátoru po automatických přechodech scénářů (`YD_START`, `PLUGGING_REVERSE`, `DC_INJECTION_STOP`) i po zásazích z VR pultu, aniž by přepisoval aktivně rozbalený `<select>`. Veškeré české popisky stavů, scénářů a tooltipů jsou centralizovány v `src/ui/labelsCs.ts`.

---

## 4. Výukové scénáře, 3D díly a WebXR v kostce

- **6 scénářů (`SimulationScenarioId`):**
  - `DOL_START`: Přímý rozběh ze sítě v `Δ` (`400 V / 50 Hz`).
  - `YD_START`: Rozběh `Y → Δ` (přepnutí po `1,5 s` se stykačovou prodlevou `40 ms` `OPEN`, nebo ručně tlačítkem).
  - `VFD_SCALAR_RAMP`: Skalární měnič `U/f` (rampa `25 Hz/s` do `50 Hz`, `U_boost = 12 V`, ruční řízení až do `80 Hz` odbuzování).
  - `PLUGGING_REVERSE`: Reverzace / brzda protiproudem (po `2,0 s` prohodí sled fází; volitelné automatické odpojení při průchodu nulou).
  - `DC_INJECTION_STOP`: Brzdění stejnosměrným proudem `I_DC` do svorek `U–V` (stojící pole, moment v nule klesá na `0 Nm`).
  - `MANUAL`: Volné laboratorní řízení všech parametrů včetně přídržné brzdy (`delay = 200 ms`, zámek `|ω_m| ≤ 0,5 rad/s`).
- **13 vybratelných 3D dílů (`MOTOR_PART_IDS`):** `stator_frame`, `terminal_box`, `stator_core`, `stator_windings`, `rotor_assembly`, `rotor_cage`, `shaft`, `end_shield_front`, `end_shield_rear`, `bearing_front`, `bearing_rear`, `cooling_fan`, `fan_cover`.
- **Meta Quest 3 WebXR:** `PinchDetector` (`< 20 mm` sepnutí / `> 32 mm` uvolnění), 1ruční 6DoF uchopení, 2ruční škálování `0,25×–3,5×` s bezskokovým přechodem při ztrátě ruky, 3D VR pult (`1024×640`, `12 Hz`), `sessionend` automaticky přepočítá `resize()`.

---

## 5. Tvrdé architektonické invarianty

- **Typová čistota:** `0` výskytů `any` v celém repozitáři (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes`).
- **Izolace fyziky:** `src/physics/` a `src/contracts/` nesmí importovat DOM API ani `three`.
- **Rozpočet Meta Quest 3 (hlídáno v `tests/sceneBudget.test.ts`):**
  - `60` draw calls (`< 150`) a `27 868` trojúhelníků (`< 400 000`) při 100 % *Exploded View* včetně 3D VR pultu a XR rukou.
  - Zero-allocation uvnitř značek `// @per-frame-begin` … `// @per-frame-end` v `main.ts`, `MotorSceneController.ts` a `XrRigController.ts`.
- **Statické `<sub>` šablony vs. dynamický `textContent`:** statické HTML šablony nesou dolní indexy (`<sub>`), kdežto živé číselné hodnoty a textové stavy se zapisují bezpečně přes `textContent`.
- **Stabilní `value="D"|"Y"` v DOM:** `<select id="sel-conn">` si zachovává interní hodnoty `"D"` a `"Y"` (nikoli `"Δ"`), zatímco viditelný text pro uživatele zobrazuje `Trojúhelník (Δ)` a `Hvězda (Y)`.

---

## 6. Mimo rozsah a souhrn auditů (`12ea0c7` — `READY`)

- **Záměrně mimo rozsah:** magnetická saturace železa, teplotní drift odporů vinutí v reálném čase, spínací harmonické PWM střídače, prostorové harmonické drážkování a dynamický dq model 5. řádu.
- **Souhrn auditů a delta reauditu:** oba nezávislé audity ([`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md), [`docs/PHYSICS_AND_TEXT_AUDIT.md`](docs/PHYSICS_AND_TEXT_AUDIT.md)) potvrdily shodu AC T-schématu, RK4 (4. řád konvergence), poměru `Y/D` i DC brzdění na úroveň strojové přesnosti `float64` (`< 10⁻¹²`). Následné opravy v commitech `67e88cc`, `630c16d` a `12ea0c7` vyřešily:
  - prioritu ručních zásahů při `YD_START` a `DC_INJECTION_STOP` (`F-01`) a ruční odpojení u nuly (`F-02`),
  - živou synchronizaci desktopového UI přes `LiveControlSynchronizer` (`F-03`),
  - rozlišení $P_2$ vs. $P_{\mathrm{zát}}$ (`F-05`), stínění klece v DC toku (`F-06`), `sessionend` `resize()` (`F-07`), `ResizeObserver.disconnect()` (`F-08`), překlad `operatingMode` (`F-09`), geometrii 5stupňové hřídele a typografii.
  - Výsledek delta reauditu na `12ea0c7` je **`READY`** (`44/44` testů, `tsc` bez chyb, čistý build). Reálný běh na fyzickém headsetu **Meta Quest 3** (snímková frekvence na XR2 Gen 2, okluze při Hand Trackingu a vizuální zalamování českých popisků na 3D VR pultu) však zůstává ve stavu **`NEOVĚŘENO`** až do ručního testu přímo v brýlích.
- **4 vědomě zdokumentované vlastnosti (bez důvodu na ně nesahat):**
  1. **`A1-F04`:** `MotorSimulator.step()` alokuje ~`23` krátkodobých objektů na krok (`~46 000/s`); per-frame audit v `sceneBudget.test.ts` hlídá Three.js/XR smyčku.
  2. **`A2-F01`:** Asymetrické rozptylové indukčnosti ze štítkového fitu (`L_1σ / L_2σ0' = 0,0414`) přesně reprodukují štítkové body, protože ze samotného štítku není rozdělení stator/rotor jednoznačně identifikovatelné.
  3. **`A2-F04`:** Změna `loadInertiaKgM2` za chodu při $\omega_m \ne 0$ zachová spojité $\omega_m$ bez přebázování `initialKineticEnergyJ`, takže `mechEnergyBalanceResidualJ` vykáže očekávaný skok $\frac{1}{2}\Delta J\,\omega_m^2$.
  4. **`A2-F05`:** Okrajové pásmo klasifikátoru `operatingMode.ts` v $s \in [-0{,}001; -0{,}00035]$ bez aktivní hystereze a bod $f_1 = 0{,}05\text{ Hz}$ (`isEnergized = true` při nulovém napětí) neovlivňují rovnice momentu ani výkonů.

---

## 7. Recept: Přidání druhého motorového presetu

1. Vytvořte JSON soubor v `src/physics/presets/<novy-motor>.json` podle schématu `motorPresetSchema` v `src/physics/presetSchema.ts` (vše v základních SI jednotkách, parametry `circuit` vztažené na ekvivalentní hvězdu jmenovitého zapojení `D`).
2. Pro kalibraci ze štítku použijte postup ze `scripts/calibratePreset.ts` a ověřte, že `calibrationMeta.anyAtBound === false` a `etaImplied` se neliší od `ratedEfficiency` o více než `0,015`.
3. Importujte JSON v `src/physics/presetLoader.ts` a zaregistrujte jeho ID v `PRESET_REGISTRY`.
4. Ověřte celý projekt příkazem `npm test && npx tsc --noEmit && npm run build`.

---

## 8. Klíčové rozhraní modulů a datový tok v běhu

### Veřejné API hlavních tříd
- **`MotorSimulator` (`src/physics/MotorSimulator.ts`):**
  - `loadScenario(scenarioId, patch?)` — resetuje RK4 vektor, čas, energetické akumulátory a nastaví výchozí konfiguraci scénáře.
  - `setConfig(patch)` — aplikuje částečnou změnu konfigurace s prioritou ručních zásahů (`F-01`, `F-02`) a přepočítá telemetrii.
  - `requestYdSwitch()` — spustí ruční přepnutí `Y → 40 ms OPEN → D` mimo automatický časovač.
  - `step()` — provede jeden deterministický krok RK4 (`dt = 0,5 ms`), vyhodnotí přídržnou brzdu, omezovač otáček a energetickou bilanci.
  - `getTelemetry()` — vrátí aktuální neměnný snímek `MotorTelemetryState`.
  - `computeStaticCharacteristics()` — vygeneruje 3kvadrantové křivky $M_e(n)$, $I_{\mathrm{line}}(n)$, $M_{\mathrm{zát}}(n)$ pro `StaticCharacteristicChart`.
- **`MotorSceneController` (`src/scene/MotorSceneController.ts`):**
  - `setExplodeTarget(value01)` / `getExplodeTarget()` — řídí plynulé rozložení motoru (`0–1`) včetně zprůhlednění kostry nad `25 %`.
  - `renderFrame(telemetry, dtS)` — aktualizuje rotaci kolem `+X`, šipky toku výkonu, pole $\vec{B}_s$ a vykreslí scénu bez alokací.
  - `resize()` — přepočítá `WebGLRenderer` a `camera.aspect` (přeskočeno během `xr.isPresenting`, automaticky voláno při `sessionend`).
  - `dispose()` — uvolní geometrie, materiály, `RoomEnvironment`, `PMREMGenerator` i `sessionend` listener.
- **`DesktopUiController` (`src/ui/DesktopUiController.ts`):**
  - `syncControlsFromSimulator()` — jednorázově srovná všechny ovládací prvky s konfigurací simulátoru (např. po ukončení VR).
  - `renderChartsAndHud(telemetry, dtS, refreshDom)` — `20 Hz` obnova měřicí tabulky, karty dílu, grafu a osciloskopu + `LiveControlSynchronizer`.
  - `dispose()` — odpojí DOM listenery i `ResizeObserver` v grafech (`F-08`).

### Tok jednoho snímku (`src/main.ts`)
1. Výpočet omezeného `realDtS <= 0,05 s` a akumulace `accumulatorS += realDtS * timeScale`.
2. Vnitřní smyčka `while (accumulatorS >= 0,0005 && steps < 200)` volá `simulator.step()`.
3. Zápis aktuálního snímku `telemetry` do kruhového bufferu osciloskopu (`ui.pushOscilloscopeSample`).
4. Pokud běží WebXR (`renderer.xr.isPresenting`): `xrRig.update(realDtS)` a `vrConsole.update(realDtS)` (throttle `12 Hz`).
5. Jinak na desktopu každých `50 ms` (`~20 Hz`): `ui.renderChartsAndHud(telemetry, realDtS, true)`.
6. Vykreslení 3D scény: `sceneController.renderFrame(telemetry, realDtS)`.
7. Uvolnění při odchodu ze stránky: `bindPageHideCleanup` ignoruje `bfcache` (`event.persisted === true`) a při skutečném opuštění volá `dispose()` nad `[xrSession, xrRig, vrConsole, ui, sceneController]`.

### Česká typografie a formátování (`src/ui/formatters.ts`, `src/ui/labelsCs.ts`)
- **Desetinná čárka a typografický minus:** `formatCz` používá desetinnou čárku (`,`), pro záporná čísla vkládá typografický minus `−` (`U+2212`) a ošetřuje `-0,0` → `0,0`.
- **Pevné mezery:** před jednotkami a znakem `%` se používá pevná mezera `NBSP` (`\u00A0`).
- **Rozlišení výkonů na hřídeli:** `netMechanicalPowerW` je užitečný výkon motoru $P_2 = (M_e - M_{\mathrm{mech}})\omega_m$, zatímco `shaftLoadPowerW` je výkon zátěže $P_{\mathrm{zát}} = M_{\mathrm{zát}}\omega_m$ (v přechodových dějích se liší o zrychlovací výkon setrvačnosti $J_{\mathrm{total}}\omega_m\dot{\omega}_m$).
- **Canvas text s dolními indexy:** `drawLabelWithSubscripts` v `formatters.ts` vykresluje indexy (`P₁`, `I_N`, `B_s`) jednotně v grafech i na 3D VR pultu.

