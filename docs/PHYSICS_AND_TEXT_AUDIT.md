# Nezávislý audit fyzikálně-matematického modelu, dokumentace a české terminologie

## 1. Identifikace a prostředí

- **Kontrolovaný commit (`git rev-parse HEAD`):** `2ed291b3ab0decd193f3bf9190d0f0cb9a93f9d6`
- **Verze prostředí:**
  - `node -v`: `v26.4.0`
  - `python3 --version`: `Python 3.9.6`
- **Pískoviště pro výpočty a zkušební běhy:** `/tmp/motor-physics-audit-sandbox` (v původním repozitáři nebyl upraven žádný existující soubor ani v něm nebyl spuštěn build, testy či kalibrace; po skončení auditu bylo pískoviště v `/tmp` smazáno).
- **Kontrolní otisk `src/physics/presets/siemens-1le1003-4kw.json` (SHA-256):**
  `f919abbfc7f5e2c3a5313085af5ff252570396d0f45d440426d6c1b6840f0c9c` (identický před i po běhu `scripts/calibratePreset.ts` v `/tmp`).
- **Stav pracovního stromu před auditem (`git status --short`):**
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
- **Stav pracovního stromu po auditu (`git status --short`):**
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
  ?? docs/PHYSICS_AND_TEXT_AUDIT.md
  ```

---

## 2. Semafor 8 kontrolovaných oblastí

| # | Kontrolovaná oblast | Stav | Věcný důkaz a shrnutí |
| --- | --- | --- | --- |
| 1 | **T-schéma a rozdělení indukčností** | `PASS WITH WARNINGS` *(norma: `NEOVĚŘENO`)* | Komplexní AC solver v `src/physics/equivalentCircuit.ts` se ve všech 3 oblastech skluzu ($s > 1$, $0 \le s \le 1$, $s < 0$) i v $s = 0$ shoduje s nezávislým Python modelem s max. relativní odchylkou $1{,}81 \times 10^{-15} < 10^{-9}$; v $s = 0$ platí $M_e(0) = 0$ a $M_e \in C^1(\mathbb{R}) \setminus C^2$. Neomezený fit ze štítku však dává extrémně asymetrický poměr $L_{1\sigma} / L_{2\sigma 0}' = 0{,}0414$ ($L_{1\sigma} / L_{2\sigma}'(50\text{ Hz}) = 0{,}0778$); vůči symetrickému rozdělení při záběru je $|\underline{U}_{\mathrm{gap}}|$ vyšší o $+71{,}71\text{ V}$ a $\Delta P_{\mathrm{Fe}}$ o $+42{,}70\text{ W}$ (tj. symetrické rozdělení dává o $-38{,}51\,\%$ nižší $|\underline{U}_{\mathrm{gap}}|$ a o $-62{,}19\,\%$ nižší $\Delta P_{\mathrm{Fe}}$). Dolní mez $L_{1\sigma}/L_{2\sigma 0}' \ge 0{,}30$ udrží odchylky všech štítkových cílů do $0{,}245\,\%$. Článkové ověření proti plnému textu placené normy ČSN EN IEC 60034-28 je `NEOVĚŘENO`. |
| 2 | **Tok a okamžité proudy** | `PASS WITH WARNINGS` | V AC režimu `airGapFluxRatio` přesně odpovídá $(E_{\mathrm{vinutí}}/f_1)/(U_{\mathrm{lineN}}/f_{1N})$ (rel. shoda $< 9 \times 10^{-16}$) a `statorPhaseCurrentsInstantA` představuje okamžité proudy **fyzických fázových vinutí** s amplitudou $\sqrt{2}\,I_{\mathrm{winding,RMS}}$, nulovým součtem a správným obracením sledu fází (`U–V–W` pro `+1`, `U–W–V` pro `-1`). Varování: v `DC_INJECTION` (`equivalentCircuit.ts:359-361`) vzorec `airGapFluxRatio` uvažuje pouze stojící MMF statoru ($L_{mc} I_{1\mathrm{eq}} \Rightarrow 2{,}6033$ v D a $4{,}5090$ v Y) a ignoruje odmagnetování proudy rotoru při $\omega_m \ne 0$ (při $\omega_N$ je skutečný tok T-schématu $0{,}1484$ v D a $0{,}2570$ v Y, tj. $5{,}70\,\%$ hodnoty kódu). V AC zapojení D navíc chybí fázový posun $+\pi/6$ napětí $\underline{U}_{UV}$ vůči $\underline{U}_{UN}$ a v bodě $f_1 = 0{,}05\text{ Hz}$ je `isEnergized = true` při nulovém napětí (`F-02`, `F-03`, `F-05`). |
| 3 | **Y/D a DC brzdění** | `PASS` | Konvence $k_{\mathrm{conn}} \in \{1, 3\}$ v AC i `DC_INJECTION` (`I_line`, `I_winding`, `U_DC`, `U_winding`, `dP_Cu1`, `dP_Cu2`, `M_e_DC(omega_m)` a větvení proudů `[+I_DC, -I_DC, 0]` v Y, `[+2/3 I_DC, -1/3 I_DC, -1/3 I_DC]` v D) se shoduje s nezávislým odvozením ze 3 fyzických vinutí v Pythonu s relativní odchylkou $\le 1{,}99 \times 10^{-15} < 10^{-9}$. Poměr momentů Y/D je exaktně $1/3$ v AC a $3\times$ v DC při shodném $I_{\mathrm{DC}}$. Bez nálezu v rovnicích solveru. |
| 4 | **RK4 a energetická bilance** | `PASS WITH WARNINGS` | Integrátor RK4 (`rk4Integrator.ts`) vykazuje 4. řád konvergence a v $t = 0{,}25\text{ s}$ při rozběhu platí $P_{\mathrm{mech,net}} - P_{2,\mathrm{shaft}} = J_{\mathrm{total}}\,\omega_m\,\dot{\omega}_m = 3470{,}9467\text{ W}$ s odchylkou $4{,}55 \times 10^{-13}\text{ W}$ a energetickým reziduem $+1{,}38 \times 10^{-8}\text{ J}$ v $t = 1{,}50\text{ s}$. Varování: volání `setConfig({ loadInertiaKgM2 })` za běhu při $\omega_m \ne 0$ nemění referenci `initialKineticEnergyJ` ani neúčtuje skok $\frac{1}{2}\Delta J\,\omega_m^2$ (pro $\Delta J = +0{,}200\text{ kg}\cdot\text{m}^2$ při $1460\text{ min}^{-1}$ vyskočí `mechEnergyBalanceResidualJ` z $+1{,}38\times 10^{-8}\text{ J}$ na $+2337{,}1375\text{ J}$, `F-04`). Klasifikátor `operatingMode.ts:60-75` má v pásmu $s \in [-0{,}001;\,-0{,}00035]$ mezeru, kde nadsynchronní brzdný stav označí jako `MOTORING` (`F-05`). |
| 5 | **Shoda `docs/physics.md`** | `PASS WITH WARNINGS` | Kalibrační skript `scripts/calibratePreset.ts` v `/tmp` reprodukuje `siemens-1le1003-4kw.json` bitově shodně (SHA-256) a všechny tabulkové hodnoty v §9 souhlasí. Varování: v `docs/physics.md` zcela chybí rovnice pro `airGapFluxRatio` a `statorPhaseCurrentsInstantA` (`F-06`), v §6 (`docs/physics.md:107`) je $I_{1\mathrm{eq}} = \sqrt{2/3}\,I_{\mathrm{DC}}$ nepřesně nazvána amplitudou prostorového vektoru namísto efektivní hodnoty ekvivalentního proudu (`F-07`), v §7 (`docs/physics.md:126`) popis podmínky uzamčení brzdy $|M_{\mathrm{set}}| \le 100\text{ Nm}$ neodpovídá kódu `canBrakeHoldAtStandstill()` v $\omega_m = 0$ (`F-08`) a v §8 chybí uvedení příspěvku `brakeTorqueNm` do `E_mech_load` i předpokladu $\dot{J}_{\mathrm{load}} = 0$. |
| 6 | **Terminologie a značení v UI** | `FAIL` | V UI se přímo vypisují syrové anglické enumy a interní identifikátory: `t.operatingMode` (`'MOTORING'` aj.) v `partInfoCard.ts:19`, `tel.supplyMode` (`'DC_INJECTION'`, `'OPEN'`) na 3D VR pultu v `vrControlConsole.ts:334`, syrové ID `siemens-1le1003-4kw` v `DesktopUiController.ts:164`, interní `desc.id` v `partInfoCard.ts:155` a programátorské názvy `U_line`, `U_winding`, `I_line`, `I_winding`, `k_conn`, `M_shaft`, `M_load`, `P_mech_net`, `P_2_shaft`, `M_s`. Dále se vyskytují věcně chybné obraty (`Maření rekuperace` při zvolené rekuperaci AFE, `E_zmařená brzda`), podtržítka místo dolních indexů a zcela chybí vysvětlení rozdílu mezi $P_2$ (`P_mech_net`) a $P_{\mathrm{zát}}$ (`P_2_shaft`, které v `partInfoCard.ts:68` navíc přebírá název „Výkon na hřídeli“). |
| 7 | **Katalog dílů a scénáře** | `PASS WITH WARNINGS` | `motorPartsCatalog.ts` obsahuje přesně 13 vybratelných položek pokrývajících 12 konstrukčních celků, plně spárovaných s 3D geometrií (`motorGeometryBuilder.ts`). Materiály i popisy funkcí odpovídají SPŠE. Varování: kromě syrového `operatingMode` na kartě `stator_frame` (`partInfoCard.ts:19`) zobrazuje tato karta `Reakční moment M_shaft` (nezahrnující moment sepnuté přídržné brzdy), `fan_cover` (`motorPartsCatalog.ts:155`) uvádí `(IP20)` bez odlišení krytí mřížky ventilátoru (IP2X) od krytí celého motoru (IP55), ložiska zobrazují celkové mechanické ztráty bez přívlastku „celkové“ a scénář `VFD_SCALAR_RAMP` má v názvu `rampa 0–80 Hz`, ačkoli automatická rampa cílí na `50 Hz`. |
| 8 | **Pravopis a typografie** | `PASS WITH WARNINGS` *(displej / VR: `NEOVĚŘENO`)* | Nalezen mluvnický překlep `Relativní tok ve mezeře` místo `v mezeře` (`partInfoCard.ts:38`), smíšená desetinná tečka a čárka v jedné větě varování validátoru (`presetSchema.ts:106`), ASCII spojovník `-` místo typografického minusu `−` (`U+2212`) u všech záporných hodnot z `formatCz` (`formatters.ts:27`) i na ose grafu (`staticCharacteristicChart.ts:234`), běžné mezery místo pevných `\u00A0` před jednotkami a `%`, nejednotné pomlčky (`–` vs. `—`) a staticky doložený přesah popisku `P_1` v `oscilloscopePanel.ts:141` při šířce plátna $< 400\text{ px}$. Skutečné vizuální zalamování na displeji a v headsetu Meta Quest 3 je `NEOVĚŘENO`. |

---

## 3. Výsledky nezávislého Python přepočtu

### 3.1 Porovnání AC obvodového solveru (`equivalentCircuit.ts`) a `MotorSimulator` s referencí v Pythonu 3

Nezávislý skript v Pythonu 3 (viz Příloha, kap. 8) načetl výhradně číselné konstanty z [siemens-1le1003-4kw.json](file:///Users/filip/Desktop/motor/src/physics/presets/siemens-1le1003-4kw.json). Pro každý testovací bod byla ověřena shoda mezi Pythonem, přímým voláním `solveAcEquivalentCircuit` / `evaluateElectricalState` a telemetrií `MotorSimulator.getTelemetry()` (včetně okamžitých proudů fází `statorPhaseCurrentsInstantA` při nenulovém $\theta_{\mathrm{field}}$ a vnitřní výkonové identity $P_1 = \Delta P_{\mathrm{Cu1}} + \Delta P_{\mathrm{Fe}} + \Delta P_{\mathrm{Cu2}} + P_{\mathrm{mech}}$).

| Bod | Režim / Vstupy | $s$ [–] | $I_{\mathrm{line}}$ [A] (Python = TS) | $M_e$ [Nm] (Python = TS) | $P_1$ [W] (Python = TS) | `airGapFluxRatio` [–] | $\cos\varphi$ [–] | $\eta$ [%] | Max. rel. odchylka (Py vs. Solver / Sim) | Tolerance | Stav |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `AC_NOM_D` | 400 V, 50 Hz, D, $+1$, $1460\text{ min}^{-1}$ | $+0{,}02667$ | `7,9117` | `+26,5162` | `+4501,347` | `0,95915` | `+0,8212` | `88,73` | `1,959e-16` | `1e-9` | `PASS` |
| `AC_NOM_Y` | 400 V, 50 Hz, Y, $+1$, $1460\text{ min}^{-1}$ | $+0{,}02667$ | `2,6372` | `+8,8387` | `+1500,449` | `0,55377` | `+0,8212` | `86,06` | `7,133e-16` | `1e-9` | `PASS` |
| `AC_SYNC_S0` | 400 V, 50 Hz, D, $+1$, $1500\text{ min}^{-1}$ | `0,00000` | `3,7467` | `0,0000` | `+158,075` | `0,99465` | `+0,0609` | `null` | `2,721e-16` | `1e-9` | `PASS` |
| `AC_START_D` | 400 V, 50 Hz, D, $+1$, $0\text{ min}^{-1}$ | $+1{,}00000$ | `53,7200` | `+65,5000` | `+21378,793` | `0,80634` | `+0,5744` | `null` | `4,339e-16` | `1e-9` | `PASS` |
| `AC_START_Y` | 400 V, 50 Hz, Y, $+1$, $0\text{ min}^{-1}$ | $+1{,}00000$ | `17,9067` | `+21,8333` | `+7126,264` | `0,46554` | `+0,5744` | `null` | `3,713e-16` | `1e-9` | `PASS` |
| `AC_PLUG_POSSEQ` | 400 V, 50 Hz, D, $+1$, $-100\text{ rad/s}$ | $+1{,}63662$ | `61,0682` | `+57,7841` | `+23385,958` | `0,79314` | `+0,5527` | `null` | `3,111e-16` | `1e-9` | `PASS` |
| `AC_PLUG_NEGSEQ_D` | 400 V, 50 Hz, D, $-1$, $+1460\text{ min}^{-1}$ | $+1{,}97333$ | `64,0201` | `-55,1416` | `+24380,017` | `0,78677` | `+0,5497` | `null` | `2,577e-16` | `1e-9` | `PASS` |
| `AC_PLUG_NEGSEQ_Y` | 400 V, 50 Hz, Y, $-1$, $+1460\text{ min}^{-1}$ | $+1{,}97333$ | `21,3400` | `-18,3805` | `+8126,672` | `0,45424` | `+0,5497` | `null` | `1,814e-15` | `1e-9` | `PASS` |
| `AC_OVERSYNC_LOSS` | 400 V, 50 Hz, D, $+1$, $1500{,}6\text{ min}^{-1}$ | $-0{,}00040$ | `3,7464` | `-0,4759` | `+83,432` | `0,99524` | `+0,0321` | `null` | `3,774e-16` | `1e-9` | `PASS` |
| `AC_REGEN_1540` | 400 V, 50 Hz, D, $+1$, $1540\text{ min}^{-1}$ | $-0{,}02667$ | `8,2428` | `-30,5724` | `-4430,818` | `1,02990` | `-0,7759` | `null` | `2,191e-16` | `1e-9` | `PASS` |
| `VFD_10HZ` | U/f ($89{,}6\text{ V}$), 10 Hz, D, $280\text{ min}^{-1}$ | $+0{,}06667$ | `5,3985` | `+15,4806` | `+601,982` | `1,01362` | `+0,7185` | `75,04` | `8,520e-16` | `1e-9` | `PASS` |
| `VFD_80HZ` | U/f ($400{,}0\text{ V}$), 80 Hz, D, $2350\text{ min}^{-1}$ | $+0{,}02083$ | `5,9299` | `+12,8540` | `+3463,521` | `0,60413` | `+0,8430` | `86,84` | `4,233e-16` | `1e-9` | `PASS` |
| `FADE_050HZ` | U/f ($15{,}880\text{ V}$), $0{,}50\text{ Hz}$, D, $\omega_m = 0$ | $+1{,}00000$ | `5,7423` | `+16,9661` | `+152,600` | `1,21822` | `+0,9662` | `null` | `6,771e-16` | `1e-9` | `PASS` |
| `FADE_0275HZ` | U/f ($7{,}067\text{ V}$), $0{,}275\text{ Hz}$, D, $\omega_m = 0$ | $+1{,}00000$ | `2,8855` | `+3,1918` | `+34,558` | `0,70633` | `+0,9784` | `null` | `6,442e-16` | `1e-9` | `PASS` |
| `FADE_005HZ` | U/f ($0{,}000\text{ V}$), $0{,}050\text{ Hz}$, D, $\omega_m = 0$ | $+1{,}00000$ | `0,0000` | `0,0000` | `0,000` | `0,00000` | `null` | `null` | `0,000e+00` | `1e-9` | `PASS` *(stav: viz `F-05`)* |
| `CUTOFF_004HZ` | U/f, $0{,}040\text{ Hz}$, D, $\omega_m = 50\text{ rad/s}$ | `null` | `0,0000` | `0,0000` | `0,000` | `0,00000` | `null` | `null` | `0,000e+00` | `1e-9` | `PASS` |
| `OPEN_COAST` | `OPEN`, $\omega_m = 100\text{ rad/s}$ | `null` | `0,0000` | `0,0000` | `0,000` | `0,00000` | `null` | `null` | `0,000e+00` | `1e-9` | `PASS` |
| `BREAKDOWN_D` | Moment zvratu (400 V, 50 Hz, D) | `0,2709605` | — | `+81,2200` | — | — | — | — | $M_{\max}$: `0,000e+00` ($s_{\max}$: `6,787e-9`*) | `1e-9` | `PASS` |

*\* Poznámka k `s_max`: Hodnota maxima $M_{\max}$ je shodná na strojovou přesnost (`0,000e+00`), zatímco numerická poloha argumentu maxima `s_max` hladké funkce s $M_e'(s_{\max}) = 0$ je v aritmetice IEEE-754 float64 principiálně podmíněna na úrovni $\sqrt{\varepsilon_{\mathrm{mach}}} \approx 1{,}5 \times 10^{-8}$.*

### 3.2 Ověření hladkosti $C^1$ (a neexistence $C^2$) u $M_e(s)$ v $s = 0$

Asymptotický rozvoj admitance rotorové větve se skinefektem v okolí $s = 0$ je $\operatorname{Re}\underline{Y}_2'(s) = \frac{s}{R_{2c0}'}\big(1 - k_R\sqrt{|s|f_1/50}\big) + O(s^2)$. Jednostranné diferenční podíly v Pythonu (400 V D, 50 Hz) potvrzují konvergenci obou jednostranných derivací ke stejné limitě $M_e'(0) \approx 1202{,}285\text{ Nm}$ a současně divergenci druhé derivace úměrně $|s|^{-1/2}$:

| Krok $h$ | Pravostranná diference $\frac{M_e(+h)-M_e(0)}{h}$ [Nm] | Levostranná diference $\frac{M_e(0)-M_e(-h)}{h}$ [Nm] | Relativní rozdíl sklonů ($C^1$) | Pravostranná 2. diference ($C^2$) [Nm] |
| --- | --- | --- | --- | --- |
| `1e-4` | `1194,955665` | `1195,670570` | `5,983e-4` | `-6,440e+4` |
| `1e-6` | `1201,580375` | `1201,587599` | `6,012e-6` | `-5,873e+5` |
| `1e-8` | `1202,214604` | `1202,214655` | `4,206e-8` | `-5,817e+6` |
| `1e-10` | `1202,278110` | `1202,278111` | `6,016e-10` | `-5,809e+7` |

### 3.3 Citlivostní analýza rozdělení $L_{1\sigma}$ vs. $L_{2\sigma 0}'$ (bod A.1a a A.1b)

#### Tabulka 1(a) — Vliv symetrického rozdělení $L_{1\sigma} = L_{2\sigma}'$ na vnitřní napětí $|\underline{U}_{\mathrm{gap}}|$ a $\Delta P_{\mathrm{Fe}}$ při záběru ($s = 1$, 400 V D, 50 Hz)

V současném presetu je celková záběrová rozptylová indukčnost při $s = 1$ ($f_2 = 50\text{ Hz}$) rovna $L_{\sigma,\mathrm{start}} = L_{1\sigma} + \frac{L_{2\sigma 0}'}{1 + k_X} = 0{,}8453 + 10{,}8675 = 11{,}7127\text{ mH}$, přičemž na stator připadá jen $7{,}22\,\%$ ($L_{1\sigma}/L_{2\sigma}'(50\text{ Hz}) = 0{,}0778$). Při symetrickém rozdělení se zachováním $L_{\sigma,\mathrm{start}}$ ($L_{1\sigma} = L_{2\sigma}'(50\text{ Hz}) = 5{,}8564\text{ mH}$) a ponechání ostatních parametrů obvodu klesne fázor vnitřního napětí ekvivalentní hvězdy $|\underline{U}_{\mathrm{gap}}|$ o **$-71{,}714\text{ V}$ ($-38{,}51\,\%$)** a ztráty v železe $\Delta P_{\mathrm{Fe}}$ o **$-42{,}696\text{ W}$ ($-62{,}19\,\%$)** (opačně vyjádřeno: současný fit dává oproti symetrickému rozdělení o $+62{,}63\,\%$ vyšší $|\underline{U}_{\mathrm{gap}}|$ a $2{,}645\times$ vyšší $\Delta P_{\mathrm{Fe}}$ při záběru):

| Varianta rozdělení (400 V D, 50 Hz, $s = 1$) | $L_{1\sigma}$ [mH] | $L_{2\sigma}'(50\text{ Hz})$ [mH] | $|\underline{U}_{\mathrm{gap}}|$ [$Y_{\mathrm{eq}}$, V] | $E_{\mathrm{vinutí}} = \sqrt{3}|\underline{U}_{\mathrm{gap}}|$ [V] | $\Delta P_{\mathrm{Fe}}$ [W] | `airGapFluxRatio` [–] | $I_z$ [A] | $M_z$ [Nm] |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Současný fit (`siemens-1le1003-4kw.json`)** | `0,845` | `10,867` | **`186,215`** | `322,535` | **`68,653`** | `0,8063` | `53,720` | `65,500` |
| **Symetrická při $s=1$ (zachováno $L_{\sigma,\mathrm{start}} = 11{,}713\text{ mH}$)** | `5,856` | `5,856` | **`114,502`** | `198,323` | **`25,957`** | `0,4958` | `52,044` | `64,570` |
| *Doplňkově: Symetrická při $s=0$ (zachováno $L_{1\sigma}+L_{2\sigma 0}' = 21{,}277\text{ mH}$)* | `10,638` | `5,659` | `87,478` | `151,516` | `15,150` | `0,3788` | `40,619` | `39,410` |
| **Rozdíl (Symetrická při $s=1$ mínus Současný fit)** | `+5,011` | `-5,011` | **`-71,714 V` (`-38,51 %`)** | `-124,212 V` (`-38,51 %`) | **`-42,696 W` (`-62,19 %`)** | `-0,3105` (`-38,51 %`) | `-1,676 A` (`-3,12 %`) | `-0,930 Nm` (`-1,42 %`) |

#### Tabulka 1(b) — Cena dolní meze poměru $L_{1\sigma} / L_{2\sigma 0}'$ při kalibraci v `/tmp`

Zkušební běhy stejného deterministického algoritmu (`48` Haltonových bodů $\times$ bounded Nelder–Mead + `4` lešticí restarty) v `/tmp`:

| Omezení v kalibraci | `objectiveResidual` | `atBound` (box) | $L_{1\sigma}$ [mH] | $L_{2\sigma 0}'$ [mH] | $k_X$ [–] | $\frac{L_{1\sigma}}{L_{2\sigma 0}'}$ | $\frac{L_{1\sigma}}{L_{2\sigma}'(50)}$ | $|\underline{U}_{\mathrm{gap}}|_{s=1}$ [V] | $\Delta P_{\mathrm{Fe},s=1}$ [W] | Odchylky 7 cílů: $M_N$ / $I_N$ / $\eta_N$ / $\cos\varphi_N$ / $M_{\max}$ / $M_z$ / $I_z$ [%] |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Bez meze (současný preset)** | `8,725e-6` | `false` | `0,845` | `20,431` | `0,880` | `0,041` | `0,078` | `186,22` | `68,65` | `-0,148` / `+0,148` / `+0,148` / `+0,148` / `0,000` / `0,000` / `0,000` |
| **$L_{1\sigma} / L_{2\sigma 0}' \ge 0{,}30$** | `2,472e-5` | `false` | `5,993` | `19,975` | `2,930` | `0,300` | `1,179` | `106,10` | `21,68` | `-0,208` / `+0,218` / `-0,063` / `+0,229` / `+0,245` / `-0,087` / `-0,176` |
| **$L_{1\sigma} / L_{2\sigma 0}' \ge 0{,}50$** | `7,565e-4` | `false` | `6,316` | `12,632` | `2,359` | `0,500` | `1,680` | `89,88` | `12,73` | `-0,621` / `+0,653` / `-1,414` / `+0,744` / `+1,592` / `-0,525` / `-1,119` |
| **$L_{1\sigma} / L_{2\sigma 0}' \ge 1{,}00$** | `1,997e-3` | `false` | `6,281` | `6,281` | `1,885` | `1,000` | `2,885` | `74,35` | `5,38` | `-1,142` / `+0,993` / `-2,800` (**FAIL** $>2\%$) / `+1,302` / `+2,244` / `-0,703` / `-1,432` |
| *Srovnávací: $L_{1\sigma} / L_{2\sigma}'(50\text{ Hz}) \ge 1{,}00$* | `8,725e-6` | `false` | `6,629` | `25,969` | `4,702` | `0,255` | `1,455` | `99,55` | `19,99` | `-0,148` / `+0,148` / `+0,148` / `+0,148` / `0,000` / `0,000` / `0,000` |

**Závěr citlivosti:** Protože skinefekt snižuje rozptyl rotoru při záběru faktorem $1/(1 + k_X)$, zavedení dolní meze $L_{1\sigma} / L_{2\sigma 0}' \ge 0{,}30$ vede při záběru k téměř symetrickému poměru $L_{1\sigma} / L_{2\sigma}'(50\text{ Hz}) = 1{,}179$ a stojí zanedbatelné navýšení rezidua (`2,47e-5` vs. `8,73e-6`, max. odchylka cílů `0,245 %`). Mez $\ge 0{,}50$ stále splní všechny tolerance kalibračního skriptu (`2 %` / `5 %`), ale zvýší chybu $\eta_N$ na `-1,41 %` a $M_{\max}$ na `+1,59 %`, neboť při záběru vynucuje $L_{1\sigma} / L_{2\sigma}'(50\text{ Hz}) = 1{,}68$.

### 3.4 Magnetický tok `airGapFluxRatio`, okamžité proudy `statorPhaseCurrentsInstantA` a DC brzdění (`DC_INJECTION`)

1. **Přesný vzorec `airGapFluxRatio` v kódu:**
   - **AC (`src/physics/equivalentCircuit.ts:237-239`):**
     $$\text{airGapFluxRatio}_{\mathrm{AC}} = \frac{|\underline{U}_{\mathrm{gap}}|\,\sqrt{3 / k_{\mathrm{conn}}} / f_1}{U_{\mathrm{lineN}} / f_{1N}},$$
     kde čitatel $E_{\mathrm{vinutí}} / f_1 = |\underline{U}_{\mathrm{gap}}|\sqrt{3/k_{\mathrm{conn}}} / f_1$ je vnitřní indukované napětí **jednoho fyzického vinutí** dělené frekvencí a jmenovatel `nominalFluxProxy = ratedLineVoltageV / ratedFrequencyHz` ($400 / 50 = 8{,}0\text{ V/Hz}$) je ideální jmenovitý poměr napětí na vinutí ku frekvenci při jmenovitém zapojení D (bez odečtení jmenovitého úbytku na statorové impedanci, proto v jmenovitém bodě D vychází `0,95915` a naprázdno `0,99465`). Při přepnutí D $\to$ Y na stejné síti 400 V klesne hodnota exaktně $1/\sqrt{3}$-krát (`0,55377`). V `OPEN` a pro $f_1 < 0{,}05\text{ Hz}$ je `0`; v `0,05 Hz` je `0`; v `0,275 Hz` je `0,70633`; na horním okraji útlumu `0,50 Hz` při $\omega_m = 0$ dává kompenzační $U_{\mathrm{boost}} = 12\text{ V}$ hodnotu `1,21822`; při U/f `10 Hz` (`280 min⁻¹`) je `1,01362`; v odbuzování `80 Hz` (`2350 min⁻¹`) klesá na `0,60413`.
   - **DC (`src/physics/equivalentCircuit.ts:359-361`):**
     $$\text{airGapFluxRatio}_{\mathrm{DC,kód}} = \frac{\sqrt{3 / k_{\mathrm{conn}}}\,L_{mc}\,I_{1\mathrm{eq}}\,2\pi f_{1N}}{U_{\mathrm{lineN}}} = \frac{\sqrt{2\,k_{\mathrm{conn}}}\,L_m\,I_{\mathrm{DC}}\,2\pi f_{1N}}{U_{\mathrm{lineN}}}.$$
     V klidu ($\omega_m = 0$) tento vztah exaktně odpovídá poměru prostorového vektoru stojícího statorového proudu ku jmenovitému magnetizačnímu proudu v lineárním (nenasyceném) obvodu (`2,6033` v D a `4,5090` v Y pro $I_{\mathrm{DC}} = 12\text{ A}$). **Při $\omega_m \ne 0$ však kód nezapočítává odmagnetující proud rotoru** — viz tabulka níže a nález `F-02`.

2. **Fyzikální význam `statorPhaseCurrentsInstantA` (`src/physics/MotorSimulator.ts:380-408`):**
   - Pole vždy představuje **okamžité proudy tří fyzických fázových vinutí** $[i_{wU}, i_{wV}, i_{wW}]$ (nikoli síťové proudy přívodů L1, L2, L3):
     - **AC režim:** amplituda je $\hat{I}_w = \sqrt{2}\,I_{\mathrm{winding,RMS}}$ (v Y rovna $\sqrt{2}\,I_{\mathrm{line}}$, v D rovna $\sqrt{2/3}\,I_{\mathrm{line}}$), okamžitý součet $i_{wU} + i_{wV} + i_{wW} = 0$ platí s přesností $< 10^{-14}\text{ A}$. Úhel je $\beta = p\,\theta_{\mathrm{field}} + \mathrm{phaseSequence}\cdot\varphi_I$; protože pro $\mathrm{phaseSequence} = -1$ platí $p\dot{\theta}_{\mathrm{field}} = -\omega_1$ a $\cos(-x) = \cos(x)$, přechází trojice $[\cos(-\omega_1 t - \varphi_I), \cos(-\omega_1 t - \varphi_I - \frac{2\pi}{3}), \cos(-\omega_1 t - \varphi_I - \frac{4\pi}{3})]$ na $[\cos(\omega_1 t + \varphi_I), \cos(\omega_1 t + \varphi_I + \frac{2\pi}{3}), \cos(\omega_1 t + \varphi_I + \frac{4\pi}{3})]$, což prohazuje sled fází V a W (`U–W–V`) při zachování správného fázového zpoždění $\varphi_I < 0$ za napětím. Mezi Y a D není modelován fázový skok $+\pi/6$ sdruženého napětí $\underline{U}_{UV}$ vůči fázovému $\underline{U}_{UN}$ (viz `F-03`).
     - **DC režim (`DC_INJECTION`, svorky U–V, W rozpojena):** v zapojení Y (`k_conn = 3`) vrací `[+I_DC, -I_DC, 0]` (`[+12, -12, 0] A`), v zapojení D (`k_conn = 1`) vrací `[+2/3 I_DC, -1/3 I_DC, -1/3 I_DC]` (`[+8, -4, -4] A`), což přesně odpovídá dělení proudu mezi přímou větev U1–U2 ($R_w = 3R_1$) a sériovou větev zbylých dvou fází ($2R_w = 6R_1$).

3. **Porovnávací tabulka DC brzdění (`I_DC = 12 A`) — Python (3 fyzická vinutí) vs. `solveDcInjectionBraking` a `MotorSimulator`:**

| Bod | Zapojení ($k_{\mathrm{conn}}$) | $\omega_m$ [rad/s] | $U_{\mathrm{DC}}$ [V] | $U_{\mathrm{winding}}$ [V] | $I_{\mathrm{line}}$ / $I_{\mathrm{winding}}$ [A] | Větve $[i_U, i_V, i_W]$ [A] | $\Delta P_{\mathrm{Cu1}} = P_1$ [W] | $M_{e,\mathrm{DC}}$ [Nm] | $\Delta P_{\mathrm{Cu2}} = -P_{\mathrm{mech}}$ [W] | Tok kód (MMF) vs. skutečný T-obvod | Max. rel. odch. (rovnice) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `DC_D_STANDSTILL` | D (`1`) | `0,0000` | `30,553` | `30,553` | `12,00` / `8,00` | `[+8, -4, -4]` | `366,64` | `0,0000` | `0,00` | `2,6033` vs. `2,6033` | `1,706e-16` |
| `DC_Y_STANDSTILL` | Y (`3`) | `0,0000` | `91,659` | `45,830` | `12,00` / `12,00` | `[+12, -12, 0]` | `1099,91` | `0,0000` | `0,00` | `4,5090` vs. `4,5090` | `1,970e-16` |
| `DC_D_50` | D (`1`) | `+50,0000` | `30,553` | `30,553` | `12,00` / `8,00` | `[+8, -4, -4]` | `366,64` | `-5,5895` | `279,47` | **`2,6033` vs. `0,2192`** | `1,706e-16` |
| `DC_Y_50` | Y (`3`) | `+50,0000` | `91,659` | `45,830` | `12,00` / `12,00` | `[+12, -12, 0]` | `1099,91` | `-16,7684` | `838,42` | **`4,5090` vs. `0,3797`** | `2,712e-16` |
| `DC_D_RATED` | D (`1`) | `+152,8908` | `30,553` | `30,553` | `12,00` / `8,00` | `[+8, -4, -4]` | `366,64` | `-2,2295` | `340,87` | **`2,6033` vs. `0,1484`** | `1,706e-16` |
| `DC_Y_RATED` | Y (`3`) | `+152,8908` | `91,659` | `45,830` | `12,00` / `12,00` | `[+12, -12, 0]` | `1099,91` | `-6,6886` | `1022,62` | **`4,5090` vs. `0,2570`** | `1,992e-15` |
| `DC_D_NEG80` | D (`1`) | `-80,0000` | `30,553` | `30,553` | `12,00` / `8,00` | `[+8, -4, -4]` | `366,64` | `+3,7680` | `301,44` | **`2,6033` vs. `0,1825`** | `2,357e-16` |

### 3.5 Výkonová bilance ve 4 kvadrantech/režimech, dynamika RK4 a reprodukce změny `J_load` za běhu (bod A.4)

1. **Znaménka výkonů, účiníku a účinnosti (400 V D, 50 Hz):**

| Režim | Otáčky / skluz | $P_1$ [W] | $P_\delta$ [W] | $P_{\mathrm{mech}}$ [W] | $P_{\mathrm{mech,net}}$ [W] | $P_{2,\mathrm{shaft}}$ [W] | $\cos\varphi$ [–] | $\eta$ [%] | Znaménková interpretace |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Motorický jmenovitý** | $1460\text{ min}^{-1}$ ($s = +0{,}02667$) | `+4501,35` | `+4165,15` | `+4054,08` | `+3994,08` | `+4005,74`* | `+0,8212` | `88,73` | $P_1 > P_\delta > P_{\mathrm{mech}} > P_{\mathrm{mech,net}} > 0$, $\cos\varphi > 0$, $\eta \in (0, 1)$. |
| **Těsně nad synchronismem** | $1500{,}6\text{ min}^{-1}$ ($s = -0{,}00040$, břemeno $-0{,}8\text{ Nm}$) | **`+83,43`** | **`-74,76`** | `-74,79` | `-138,17` | `-125,71` | **`+0,0321`** | `null` | $M_e = -0{,}476\text{ Nm} < 0$, generovaný výkon $\|P_\delta\| = 74{,}76\text{ W}$ ještě nepokryje ztráty statoru ($\Delta P_{\mathrm{Fe}} + \Delta P_{\mathrm{Cu1}} = 158{,}19\text{ W}$), takže $P_1 > 0$ a $\cos\varphi > 0$. |
| **Plná rekuperace** | $1540\text{ min}^{-1}$ ($s = -0{,}02667$, břemeno $-31\text{ Nm}$) | **`-4430,82`** | `-4802,31` | `-4930,37` | `-4997,12` | `-4999,32` | **`-0,7759`** | `null` | Hnací břemeno dodává výkon do hřídele ($P_{2,\mathrm{shaft}} < 0$), $\Delta P_{\mathrm{Cu2}} = sP_\delta = +128{,}06\text{ W} > 0$, čistý výkon $-P_1 = 4{,}431\text{ kW}$ se vrací do sítě / maří v rezistoru, $\cos\varphi < 0$. |
| **Brzdění protiproudem** | $-100\text{ rad/s}$ ($s = +1{,}63662$, viskózní zátěž) | **`+23385,96`** | **`+9076,70`** | **`-5778,41`** | `-5804,07` | `+1713,64` | `+0,5527` | `null` | Do klece rotoru teče výkon ze sítě ($P_\delta > 0$) i mechanický výkon z hřídele ($-P_{\mathrm{mech}} > 0$); obojí se mění v Joulovo teplo $\Delta P_{\mathrm{Cu2}} = sP_\delta = 14855{,}10\text{ W}$. |

*\* Při pevně zadaném `omega_m = 152,8908 rad/s` a `loadTorqueSetpointNm = 26,2 Nm` je okamžitý odebíraný výkon zátěže $26{,}2 \times 152{,}8908 = 4005{,}74\text{ W}$, zatímco ustálená rovnováha momentu $M_{\mathrm{shaft}} = 26{,}1237\text{ Nm}$ nastává při $1459{,}88\text{ min}^{-1}$.*

2. **Dynamická výkonová bilance při rozběhu (`DOL_START`, $t = 0{,}25\text{ s}$, 500 kroků RK4 s $\Delta t = 0{,}5\text{ ms}$, $J_{\mathrm{total}} = 0{,}100\text{ kg}\cdot\text{m}^2$):**
   - $\omega_m(0{,}25\text{ s}) = 147{,}6248776087\text{ rad/s}$ (shoda Python vs. `MotorSimulator`: `0,000e+00`).
   - $P_{\mathrm{mech,net}} = 7205{,}5022\text{ W}$, $P_{2,\mathrm{shaft}} = 3734{,}5555\text{ W}$.
   - Rozdíl $P_{\mathrm{mech,net}} - P_{2,\mathrm{shaft}} = 3470{,}946668\text{ W}$; dynamický výkon $J_{\mathrm{total}}\,\omega_m\,\frac{\mathrm{d}\omega_m}{\mathrm{d}t} = 3470{,}946668\text{ W}$ (**absolutní odchylka $4{,}55 \times 10^{-13}\text{ W}$**; platí pro uvolněnou přídržnou brzdu $M_{\mathrm{brake}} = 0$).

3. **Reprodukce skokové změny `setConfig({ loadInertiaKgM2 })` za běhu v `/tmp` (`DOL_START`, $t = 1{,}50\text{ s}$):**

| Okamžik / operace | `J_total` [$\text{kg}\cdot\text{m}^2$] | `omega_m` [rad/s] | `kineticEnergyJ` [J] | `mechEnergyBalanceResidualJ` [J] | `discreteClampEnergyJ` [J] | Teoretický skok $\frac{1}{2}\Delta J\,\omega_m^2$ [J] |
| --- | --- | --- | --- | --- | --- | --- |
| Těsně před změnou ($t = 1{,}50\text{ s}$, `J_load = 0,089`) | `0,100` | `152,876994` | `1168,568759` | **`+1,376452e-8`** | `0,000000` | — |
| Těsně po `setConfig({ loadInertiaKgM2: 0.289 })` ($\Delta J = +0{,}200$) | `0,300` | `152,876994` | `3505,706276` | **`+2337,137517`** | `0,000000` | `+2337,137517` (`relErr = 0`) |
| Po dalších $0{,}10\text{ s}$ běhu ($t = 1{,}60\text{ s}$) | `0,300` | `152,876994` | `3505,706276` | **`+2337,137517`** | `0,000000` | trvalý posun rezidua |
| Těsně po `setConfig({ loadInertiaKgM2: 0.039 })` ($\Delta J = -0{,}250$) | `0,050` | `152,876994` | `584,284379` | **`-584,284379`** | `0,000000` | `-2921,421897` vůči předchozímu |

---

## 4. Potvrzené nálezy ve fyzice, matematice a `docs/physics.md`

*Oblasti bez chyby v rovnicích (`Bez nálezu`):* komplexní algebra AC T-schématu v `solveAcEquivalentCircuit`, hladkost $C^1$ v $s = 0$, rovnice momentu a ztrát v `solveDcInjectionBraking`, 9prvkový integrátor `Rk4Integrator` při konstantním `J_load` a bitový determinismus `scripts/calibratePreset.ts`.

### `F-01` — Silná asymetrie kalibrovaných rozptylových indukčností $L_{1\sigma} \ll L_{2\sigma 0}'$ a citlivost vnitřních veličin při záběru
- **Štítek důkazu:** `REPRODUKOVÁNO`
- **Závažnost:** Střední (nemění svorkové štítkové cíle, ale při záběru nadhodnocuje vnitřní napětí $|\underline{U}_{\mathrm{gap}}|$ o $+62{,}6\,\%$ a $\Delta P_{\mathrm{Fe}}$ $2{,}65\times$ oproti symetrické konvenci)
- **Místo a doslovný citát (`nl -ba`):**
  - [siemens-1le1003-4kw.json](file:///Users/filip/Desktop/motor/src/physics/presets/siemens-1le1003-4kw.json#L26-L30):
    ```json
    26	    "l1SigmaH": 0.0008452768241157734,
    ...
    30	    "l2SigmaPrime0H": 0.020431478532775854,
    ```
  - [calibratePreset.ts](file:///Users/filip/Desktop/motor/scripts/calibratePreset.ts#L115-L118):
    ```ts
    115	  const minLm = 5 * Math.max(l1s, l2s0);
    116	  if (lm < minLm) {
    117	    return 1e6 + (minLm - lm) * 1e6;
    118	  }
    ```
- **Rozbor:** Ze samotných svorkových štítkových bodů není poměr $L_{1\sigma} / L_{2\sigma}'$ jednoznačně identifikovatelný. Optimalizátor bez regularizace poměru nastavil $L_{1\sigma} / L_{2\sigma 0}' = 0{,}0414$ ($L_{1\sigma} / L_{2\sigma}'(50\text{ Hz}) = 0{,}0778$), což při záběru potlačuje úbytek napětí na statoru a zvyšuje $|\underline{U}_{\mathrm{gap}}|$ i `airGapFluxRatio` (`80,6 %` místo `49,6 %` u symetrického rozdělení).
- **Návrh opravy:** V dokumentaci [physics.md](file:///Users/filip/Desktop/motor/docs/physics.md) uvést neidentifikovatelnost poměru $L_{1\sigma}/L_{2\sigma}'$ ze štítkových dat, případně volitelně doplnit do `scripts/calibratePreset.ts` vazbu $L_{1\sigma}/L_{2\sigma 0}' \ge 0{,}30$ (nebo měkkou regularizaci směrem k $L_{1\sigma} \approx L_{2\sigma}'(50\text{ Hz})$) a přegenerovat preset.

### `F-02` — `airGapFluxRatio` v `DC_INJECTION` zanedbává odmagnetování proudy rotoru při $\omega_m \ne 0$
- **Štítek důkazu:** `REPRODUKOVÁNO`
- **Závažnost:** Střední (ovlivňuje vizualizaci pole $\vec{B}_s$ a procentní údaj toku na kartách dílů během DC brzdění; brzdný moment $M_{e,\mathrm{DC}}$ tím není dotčen, neboť ten reakci kotvy uvažuje správně)
- **Místo a doslovný citát (`nl -ba`):**
  - [equivalentCircuit.ts](file:///Users/filip/Desktop/motor/src/physics/equivalentCircuit.ts#L359-L361):
    ```ts
    359	  const airGapFluxRatio =
    360	    (Math.sqrt(3 / kConn) * lmc * i1Eq * 2 * Math.PI * nameplate.ratedFrequencyHz) /
    361	    nameplate.ratedLineVoltageV;
    ```
- **Rozbor:** Vzorec na řádcích 359–361 počítá spřažený tok v mezeře z plného statorového proudu $L_{mc} I_{1\mathrm{eq}}$ (stojící stav $\omega_m = 0$), takže pro $I_{\mathrm{DC}} = 12\text{ A}$ vrací konstantní hodnotu `2,6033` (`260,3 %` v D) a `4,5090` (`450,9 %` v Y) při jakýchkoli otáčkách. Ve stejném lineárním T-obvodu přitom indukované proudy rotoru při $\omega_e = p|\omega_m| > 0$ vytlačují tok z mezery činitelem $|\underline{I}_m|/I_{1\mathrm{eq}} = \sqrt{\frac{(R_{2c}')^2 + (\omega_e L_{2c}')^2}{(R_{2c}')^2 + \omega_e^2(L_{mc} + L_{2c}')^2}}$, takže při $\omega_N = 152{,}89\text{ rad/s}$ je skutečný bezrozměrný tok v mezeře pouze `0,1484` (`14,8 %` v D) a `0,2570` (`25,7 %` v Y), tj. $17{,}5\times$ nižší.
- **Návrh opravy:** Vynásobit `airGapFluxRatio` v `solveDcInjectionBraking` faktorem `Math.sqrt((r2c * r2c + Math.pow(omegaE * l2c, 2)) / denom)` (kde `denom` je již spočteno na řádku 342) a zdokumentovat, že v klidu bez modelu saturace roste lineární tok úměrně $I_{\mathrm{DC}}$.

### `F-03` — Fázová reference `statorPhaseCurrentsInstantA` při přepnutí mezi Y a D a u jednotky s `nominalConnection = 'Y'`
- **Štítek důkazu:** `DOLOŽENO KÓDEM`
- **Závažnost:** Nízká (čistě fázový posun animace 3D vinutí o $30^\circ$ el. v D vůči síťovému fázovému napětí $\underline{U}_{L1\text{-}N}$; momenty, výkony a RMS hodnoty jsou exaktní)
- **Místo a doslovný citát (`nl -ba`):**
  - [MotorSimulator.ts](file:///Users/filip/Desktop/motor/src/physics/MotorSimulator.ts#L397-L401):
    ```ts
    397	        const amp = Math.SQRT2 * elec.currentWindingRmsA;
    398	        const baseAngle =
    399	          this.preset.nameplate.polePairs * thetaField +
    400	          this.config.phaseSequence * elec.currentPhaseRad;
    401	        const phaseOffset = (2 * Math.PI) / 3;
    ```
  - [equivalentCircuit.ts](file:///Users/filip/Desktop/motor/src/physics/equivalentCircuit.ts#L237-L239):
    ```ts
    237	  const nominalFluxProxy = nameplate.ratedLineVoltageV / nameplate.ratedFrequencyHz;
    238	  const airGapFluxRatio =
    239	    (airGapVoltageV * Math.sqrt(3 / kConn)) / frequencyHz / nominalFluxProxy;
    ```
- **Rozbor:**
  1. V zapojení D je vinutí U1–U2 připojeno na sdružené napětí $\underline{U}_{L1\text{-}L2}$, které předbíhá fázové napětí $\underline{U}_{L1\text{-}N}$ o $+\mathrm{phaseSequence}\cdot\pi/6$, zatímco `elec.currentPhaseRad` je úhel síťového proudu $\underline{I}_1$ vůči $\underline{U}_{L1\text{-}N}$. Při přepnutí Y $\to$ D se tak neprojeví skutečný fázový skok $+\pi/6$ el. v proudu vinutí.
  2. Schéma Zod v `presetSchema.ts:42` povoluje `nominalConnection: z.enum(['D', 'Y'])`, avšak `nominalFluxProxy` v `equivalentCircuit.ts:237` (a stejně v DC na řádku 360–361) předpokládá jmenovité napětí vinutí rovné `ratedLineVoltageV` (platné jen pro `nominalConnection === 'D'`; pro motor se jmenovitým zapojením Y by jmenovité napětí vinutí bylo `ratedLineVoltageV / Math.sqrt(3)`).
- **Návrh opravy:** Zdokumentovat konvenci vztažné osy $\theta_{\mathrm{field}}$ (nebo v D přičíst `this.config.phaseSequence * (Math.PI / 6)` k úhlu proudu vinutí) a v `nominalFluxProxy` zohlednit `preset.nominalConnection === 'Y' ? ratedLineVoltageV / SQRT3 : ratedLineVoltageV`.

### `F-04` — Diskrétní skok `mechEnergyBalanceResidualJ` při změně `loadInertiaKgM2` za chodu ($\omega_m \ne 0$)
- **Štítek důkazu:** `REPRODUKOVÁNO`
- **Závažnost:** Střední (porušuje invariant `< 1e-3 J` deklarovaný v kontraktu `MotorState.ts:346` a `docs/physics.md:143` při pohybu posuvníku `Setrvačnost zátěže J_load` za chodu)
- **Místo a doslovný citát (`nl -ba`):**
  - [MotorSimulator.ts](file:///Users/filip/Desktop/motor/src/physics/MotorSimulator.ts#L94-L107):
    ```ts
    94	  setConfig(patch: Partial<SimulationConfig>): void {
    95	    this.config = sanitizeSimulationConfig({
    96	      ...this.config,
    97	      ...patch,
    98	    });
    ...
    106	    this.telemetry = this.buildTelemetry();
    107	  }
    ```
  - [MotorState.ts](file:///Users/filip/Desktop/motor/src/contracts/MotorState.ts#L346-L347):
    ```ts
    346	  /** delta_E_kin − (E_mech − E_mech_loss − E_mech_load), delta_E_kin = E_kin(t) − E_kin(0) (E_kin(0) captured at reset). On smooth runs < 1e-3 J; with discrete clamps it equals ≈ −discreteClampEnergyJ. */
    347	  readonly mechEnergyBalanceResidualJ: number;
    ```
- **Rozbor:** Změna parametru `loadInertiaKgM2` při $\omega_m \ne 0$ ponechá $\omega_m$ spojité (což je pro interaktivní posuvník vhodné), ale změní $E_{\mathrm{kin}} = \frac{1}{2}(J_{\mathrm{rotor}} + J_{\mathrm{load}})\omega_m^2$ o $\frac{1}{2}\Delta J\,\omega_m^2$ bez přebázování `initialKineticEnergyJ` a bez započtení do samostatného čítače parametrické změny. Při $\omega_m = 152{,}88\text{ rad/s}$ a $\Delta J = +0{,}200\text{ kg}\cdot\text{m}^2$ vyskočí `mechEnergyBalanceResidualJ` na `+2337,14 J`.
- **Návrh opravy:** V `setConfig()` před přepsáním `this.config` vyčíslit `deltaJ = nextTotalJ - prevTotalJ` a přičíst `0.5 * deltaJ * omegaM * omegaM` k `this.initialKineticEnergyJ` (nebo zavést pole `inertiaStepEnergyOffsetJ`), a pravidlo výslovně popsat v `docs/physics.md` §8 i v `MotorState.ts:346`.

### `F-05` — Dva okrajové stavy klasifikátoru `operatingMode`: pásmo $s \in [-0{,}001;\,-0{,}00035]$ a bod $f_1 = 0{,}05\text{ Hz}$
- **Štítek důkazu:** `REPRODUKOVÁNO`
- **Závažnost:** Nízká (pouze stavový štítek `operatingMode` / `isStarting` v úzkých hraničních pásmech; obvodové a dynamické rovnice počítají přesně)
- **Místo a doslovný citát (`nl -ba`):**
  - [operatingMode.ts](file:///Users/filip/Desktop/motor/src/physics/operatingMode.ts#L60-L81):
    ```ts
    60	  if (slip !== null && omegaSync !== null && omegaSync !== 0) {
    61	    const regenTorqueActive =
    62	      input.electromagneticTorqueNm * Math.sign(omegaSync) < -0.05;
    63	    const slipInRegen = prevRegenLatched ? slip <= -0.0003 : slip < -0.001;
    64	    if (regenTorqueActive && slipInRegen) {
    65	      return { mode: 'REGEN_BRAKING', regenLatched: true, isStarting: false };
    66	    }
    67	  }
    68	
    69	  if (
    70	    slip !== null &&
    71	    Math.abs(slip) <= 0.003 &&
    72	    Math.abs(input.shaftTorqueNm) < 0.8
    73	  ) {
    74	    return { mode: 'NO_LOAD_NEAR_SYNC', regenLatched: false, isStarting: false };
    75	  }
    76	
    77	  return {
    78	    mode: 'MOTORING',
    79	    regenLatched: false,
    80	    isStarting: slip !== null && slip > 0.15,
    81	  };
    ```
  - [equivalentCircuit.ts](file:///Users/filip/Desktop/motor/src/physics/equivalentCircuit.ts#L398-L401):
    ```ts
    398	  if (
    399	    config.supplyMode === 'OPEN' ||
    400	    (config.supplyMode === 'AC' && config.frequencyHz < LOW_FREQ_CUTOFF_HZ)
    401	  ) {
    ```
- **Rozbor:**
  1. Při přechodu do nadsynchronních otáček bez sepnuté hystereze (`prevRegenLatched === false`) pro $s = -0{,}0004$ ($1500{,}6\text{ min}^{-1}$) je $M_e = -0{,}476\text{ Nm}$ a $|M_{\mathrm{shaft}}| = 0{,}859\text{ Nm} > 0{,}8\text{ Nm}$. Nesplní se ani podmínka `slip < -0.001` (ř. 63), ani `|M_shaft| < 0.8` (ř. 72), takže brzdící nadsynchronní stav propadne do `MOTORING` (`Motorický chod`).
  2. V přesném hraničním bodě $f_1 = 0{,}05\text{ Hz}$ platí `alpha = 0` ($U_{\mathrm{line}} = 0\text{ V}$, $I = 0\text{ A}$, $M_e = 0\text{ Nm}$), ale díky ostré nerovnosti `< 0.05` (ř. 400) vrací `evaluateElectricalState` `isEnergized: true`, uvolňuje přídržnou brzdu a hlásí `MOTORING` s odznakem `Rozběh (s > 15 %)`.
- **Návrh opravy:** V `equivalentCircuit.ts:400` změnit `< LOW_FREQ_CUTOFF_HZ` na `<= LOW_FREQ_CUTOFF_HZ` (spojitost momentu i napětí v `0,05 Hz` zůstane zachována, protože `alpha(0.05) = 0`) a v `operatingMode.ts` pokrýt pásmo `slip < 0 && shaftTorqueNm * Math.sign(omegaSync) <= -0.8` stavem `NO_LOAD_NEAR_SYNC` nebo upravit práh `NO_LOAD_NEAR_SYNC`.

### `F-06` — Chybějící dokumentace `airGapFluxRatio` a `statorPhaseCurrentsInstantA` v `docs/physics.md`
- **Štítek důkazu:** `DOLOŽENO KÓDEM`
- **Závažnost:** Nízká (neúplnost dokumentace vůči kódu `src/physics/`)
- **Místo a doslovný citát (`nl -ba`):**
  - [equivalentCircuit.ts](file:///Users/filip/Desktop/motor/src/physics/equivalentCircuit.ts#L237-L239) a [MotorSimulator.ts](file:///Users/filip/Desktop/motor/src/physics/MotorSimulator.ts#L380-L408) implementují výpočet relativního toku a okamžitých proudů vinutí, avšak v [physics.md](file:///Users/filip/Desktop/motor/docs/physics.md#L90-L116) (§5 a §6) nejsou tyto rovnice uvedeny vůbec:
    ```markdown
    92	- Vzduchová mezera a moment: $P_\delta = 3 |\underline{U}_{\mathrm{gap}}|^2 \operatorname{Re}(\underline{Y}_2'(s))$, $M_e = P_\delta / \omega_{\mathrm{sync}}$, $\omega_{\mathrm{sync}} = \mathrm{phaseSequence} \cdot 2\pi f_1 / p$.
    ```
- **Návrh opravy:** Doplnit do `docs/physics.md` §5 a §6 přesné vzorce `airGapFluxRatio` (včetně definice jmenovatele `U_lineN / f_1N`) a okamžitých fázových proudů vinutí $i_{wU}, i_{wV}, i_{wW}$ pro AC i DC režim.

### `F-07` — Terminologická nepřesnost u $I_{1\mathrm{eq}} = \sqrt{2/3}\,I_{\mathrm{DC}}$ v `docs/physics.md`
- **Štítek důkazu:** `DOLOŽENO KÓDEM`
- **Závažnost:** Nízká (samotný vzorec v kódu je správně, jde o nepřesný slovní popis v dokumentaci)
- **Místo a doslovný citát (`nl -ba`):**
  - [physics.md](file:///Users/filip/Desktop/motor/docs/physics.md#L107):
    ```markdown
    107	Pro amplitudu prostorového vektoru statorového proudu v normované souřadné soustavě vychází v obou zapojeních shodně $I_{1\mathrm{eq}} = \sqrt{2/3}\,I_{\mathrm{DC}}$. Ztráty statoru jsou vždy $\Delta P_{\mathrm{Cu1}} = 3 R_{1c} I_{1\mathrm{eq}}^2 = 2 R_{1c} I_{\mathrm{DC}}^2 = P_1$.
    ```
- **Rozbor:** V amplitudově invariantní Clarkeově transformaci má prostorový vektor proudů fyzických vinutí velikost $|\underline{i}_s| = \frac{2}{3} I_{\mathrm{DC}}$ (v D) a $\frac{2}{\sqrt{3}} I_{\mathrm{DC}}$ (v Y) a ve výkonovém vztahu pak vystupuje činitel $\frac{3}{2}$, nikoli $3$. Ve výkonově invariantní transformaci svorkových proudů $[I_{\mathrm{DC}}, -I_{\mathrm{DC}}, 0]$ je norma vektoru $\sqrt{2}\,I_{\mathrm{DC}}$. Veličina $I_{1\mathrm{eq}} = \sqrt{2/3}\,I_{\mathrm{DC}}$ je **efektivní (RMS) hodnota ekvivalentního fázového proudu jednofázového náhradního Y-schématu** (proto v $\Delta P_{\mathrm{Cu1}} = 3 R_{1c} I_{1\mathrm{eq}}^2$ i v čitateli $M_{e,\mathrm{DC}}$ stojí koeficient $3$).
- **Návrh opravy:** Upravit formulaci v `docs/physics.md:107` na *„Pro efektivní hodnotu ekvivalentního fázového proudu jednofázového náhradního Y-schématu vychází v obou zapojeních shodně $I_{1\mathrm{eq}} = \sqrt{2/3}\,I_{\mathrm{DC}}$“*.

### `F-08` — Rozdíly v popisu přídržné brzdy a energetického integrálu `E_mech_load` v `docs/physics.md` oproti kódu
- **Štítek důkazu:** `DOLOŽENO KÓDEM`
- **Závažnost:** Nízká (nesoulad textu dokumentace se skutečnou logikou v `MotorSimulator.ts`)
- **Místo a doslovný citát (`nl -ba`):**
  - [physics.md](file:///Users/filip/Desktop/motor/docs/physics.md#L126):
    ```markdown
    126	2. **Přídržná brzda (`holdingBrakeEnabled`):** Pod proudem se okamžitě uvolní (`deenergizedElapsedS = 0`). V beznapěťovém stavu zapadne po zpoždění $t_{\mathrm{brake,delay}} = 0{,}200\text{ s}$ (takže $40\text{ ms}$ stykačová prodleva při Y/D brzdu nezapne). Při $|\omega_m| > 0{,}5\text{ rad/s}$ brzdí spojitým momentem $M_{\mathrm{brake}} = 100\tanh(\omega_m / 0{,}2)\text{ Nm}$; při poklesu $|\omega_m| \le 0{,}5\text{ rad/s}$ a $|M_{\mathrm{set}}| \le 100\text{ Nm}$ se hřídel diskrétně uzamkne ($\omega_m = 0$).
    ```
  - [MotorSimulator.ts](file:///Users/filip/Desktop/motor/src/physics/MotorSimulator.ts#L260-L268) a [MotorSimulator.ts](file:///Users/filip/Desktop/motor/src/physics/MotorSimulator.ts#L333):
    ```ts
    260	  private canBrakeHoldAtStandstill(): boolean {
    261	    const standstillLoadNm = evaluateLoadTorque(
    262	      this.config.loadProfile,
    263	      this.config.loadTorqueSetpointNm,
    264	      0,
    265	      this.preset.nameplate.ratedOmegaMechRadS,
    266	    );
    267	    return Math.abs(standstillLoadNm) <= this.config.holdingBrakeMaxTorqueNm;
    268	  }
    ...
    333	    dy[RK4_STATE_INDEX.E_MECH_LOAD] = (loadTorqueNm + brakeTorqueNm) * omegaM;
    ```
- **Rozbor:**
  1. Kód netestuje $|M_{\mathrm{set}}| \le 100\text{ Nm}$, nýbrž $|M_{\mathrm{load}}(\omega_m = 0)| \le M_{\mathrm{brake,max}}$ (pro pasivní zátěže je $M_{\mathrm{load}}(0) = 0$ vždy, pro `ACTIVE_HOIST` je $M_{\mathrm{set}}$ omezen na $[-40, 50]\text{ Nm}$). Při `reset(0)` v režimu `OPEN` navíc brzda zapadne a uzamkne hřídel okamžitě v $t = 0\text{ s}$ (`MotorSimulator.ts:129-137`) bez čekání $200\text{ ms}$.
  2. V §8 (`docs/physics.md:137-143`) není uvedeno, že stavová proměnná $E_{\mathrm{mech,load}}$ integruje součet `(loadTorqueNm + brakeTorqueNm) * omegaM` (tedy práci vnější zátěže i kluzné tření přídržné brzdy před uzamčením).
- **Návrh opravy:** Zpřesnit §7 bod 2 a §8 v `docs/physics.md` přesně podle `canBrakeHoldAtStandstill()`, `reset(0)` a derivace `dy[E_MECH_LOAD]`.

---

## 5. Audit české terminologie, katalogu dílů, scénářů a typografie

### 5.1 Zásady sjednocení značení dle SPŠE a ČSN EN IEC 80000-6 ed. 2

1. **Rozlišení a didaktické vysvětlení $P_2$ (`P_mech_net`) vs. $P_{\mathrm{zát}}$ (`P_2_shaft`):**
   - V elektrotechnické praxi a na SPŠE (i dle ČSN EN IEC 60034-2-1) označuje **$P_2$** výhradně **čistý mechanický výkon motoru na hřídeli** ($P_2 = P_\delta - \Delta P_{\mathrm{Cu2}} - \Delta P_{\mathrm{mech}} = M_2\,\omega_m$), který vstupuje do účinnosti $\eta = P_2 / P_1$. Současné UI v `telemetryTable.ts:55-56` a `partInfoCard.ts:68` označuje výkon motoru anglickým `P_mech_net`, zatímco výkon odebíraný zátěží $M_{\mathrm{load}}\,\omega_m$ označuje zavádějícím identifikátorem `P_2_shaft` (na kartě hřídele dokonce s popiskem *„Výkon na hřídeli P_2_shaft“*) a nikde nevysvětluje, proč se obě hodnoty při rozběhu či brzdění liší.
   - **Doporučení:** Přejmenovat `pMechNet` na **`P<sub>2</sub> (výkon na hřídeli)`** a `p2Shaft` na **`P<sub>zát</sub> (příkon zátěže)`**, u obou řádků doplnit vysvětlující atribut `title` s rovnicí dynamické bilance $P_2 - P_{\mathrm{zát}} = J\,\omega_m\,\frac{\mathrm{d}\omega_m}{\mathrm{d}t}$ (při uvolněné přídržné brzdě) a na kartě hřídele zobrazovat obě veličiny vedle sebe.
2. **Značení momentů bez kolize se záběrovým momentem $M_z$:**
   - Protože v `docs/physics.md` i v učebnicích SPŠE značí $M_z$ a $I_z$ *záběrový moment a proud*, doporučuje se značit elektromagnetický moment `M<sub>e</sub>`, moment na hřídeli `M<sub>2</sub>` (místo `M_shaft` a `M_s`) a moment zátěže `M<sub>zát</sub>` (místo `M_load`).
3. **Sjednocení značení zapojení vinutí na `Δ` a `Y` v celém UI:**
   - Interní TypeScript typ `ConnectionType = 'D' | 'Y'` v `src/contracts/MotorState.ts` ponechat beze změny, ale veškeré uživatelské texty v DOM, 2D grafech i na 3D VR pultu sjednotit na symboly **`Δ`** (trojúhelník) a **`Y`** (hvězda), u volby zapojení uvést *„Trojúhelník (Δ)“* a *„Hvězda (Y)“* bez interního `k_conn`.
4. **Formátování dolních indexů v DOM (`<sub>`) a na `CanvasTexture` 3D VR pultu:**
   - V HTML tabulce (`telemetryTable.ts`) a kartách (`partInfoCard.ts`, `DesktopUiController.ts`) nahradit podtržítka značkou `<sub>...</sub>` (protože Unicode neobsahuje dolní indexy pro písmena jako `Cu`, `Fe`, `DC`, `celk`, `zát`).
   - Pro `CanvasTexture` na 3D VR pultu (`src/xr/vrControlConsole.ts`, a shodně pro `oscilloscopePanel.ts` / `staticCharacteristicChart.ts`) použít lehkou bezalokační pomocnou funkci vykreslující úseky za znakem `'_'` zmenšeným písmem posunutým o `0,22 * fontPx` dolů:
     ```ts
     function drawLabelWithSubscripts(
       ctx: CanvasRenderingContext2D,
       text: string,
       x: number,
       y: number,
       fontPx: number,
       fontFamily = 'system-ui, sans-serif',
       fontWeight = 'bold',
     ): number {
       let cursorX = x;
       let idx = 0;
       const subPx = Math.round(fontPx * 0.74);
       const subOffsetY = Math.round(fontPx * 0.22);
       while (idx < text.length) {
         const under = text.indexOf('_', idx);
         const baseChunk = under === -1 ? text.slice(idx) : text.slice(idx, under);
         if (baseChunk.length > 0) {
           ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
           ctx.fillText(baseChunk, cursorX, y);
           cursorX += ctx.measureText(baseChunk).width;
         }
         if (under === -1) break;
         let endSub = under + 1;
         while (endSub < text.length && text[endSub] !== ' ' && text[endSub] !== '(' && text[endSub] !== ')' && text[endSub] !== '=' && text[endSub] !== ':' && text[endSub] !== ',') {
           endSub += 1;
         }
         const subChunk = text.slice(under + 1, endSub);
         if (subChunk.length > 0) {
           ctx.font = `${fontWeight} ${subPx}px ${fontFamily}`;
           ctx.fillText(subChunk, cursorX, y + subOffsetY);
           cursorX += ctx.measureText(subChunk).width;
         }
         idx = endSub;
       }
       return cursorX;
     }
     ```
     *Funkce nevytváří žádná pole ani objekty (`new Vector...` apod.), takže zachovává rozpočet nulových alokací kontrolovaný testem `tests/sceneBudget.test.ts`.*

### 5.2 Kompletní převodní tabulka terminologie, značení a textů UI

| `Soubor:řádek` (`nl -ba`) | Současný text (doslovný citát) | Problém | Doporučený český tvar (DOM `<sub>` / VR Canvas) |
| --- | --- | --- | --- |
| [index.html:6](file:///Users/filip/Desktop/motor/index.html#L6) | `<title>3fázový asynchronní motor — interaktivní 3D a VR simulace (SPŠE)</title>` | Anglosaská čtverčíková pomlčka `—` místo české `–` (`U+2013`). | `<title>Trojfázový asynchronní motor – interaktivní 3D a VR simulace (SPŠE)</title>` |
| [DesktopUiController.ts:94](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L94) | `<h1>3fázový asynchronní motor s kotvou nakrátko</h1>` | Číslicová zkratka v hlavním nadpisu (drobná stylová nejednotnost s `trojfázový` v katalogu). | `<h1>Trojfázový asynchronní motor s kotvou nakrátko</h1>` |
| [DesktopUiController.ts:116](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L116), `353`, `465` | `<span>Rozložit: <strong id="explode-val">0 %</strong></span>` | Běžná mezera před `%` místo pevné mezery `\u00A0` (`&nbsp;`). | `<span>Rozložit: <strong id="explode-val">0&nbsp;%</strong></span>` (v JS `${Math.round(clamped)}\u00A0%`) |
| [DesktopUiController.ts:120](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L120) | `<span>Slow-Motion: <strong id="slowmo-val">1,00×</strong></span>` | Anglicismus `Slow-Motion`. | `<span>Zpomalení času: <strong id="slowmo-val">1,00×</strong></span>` |
| [DesktopUiController.ts:128](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L128) | `<label class="toolbar-check"><input id="chk-field" type="checkbox" checked /> Pole B_s</label>` | ASCII podtržítko `B_s`. | `<label class="toolbar-check"><input id="chk-field" type="checkbox" checked /> Pole <i>B</i><sub>s</sub></label>` |
| [DesktopUiController.ts:130](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L130) | `<button type="button" class="btn-mini" id="btn-cam-terminal">Svorkovnice Y/D</button>` | Sjednocení značení zapojení na `Y/Δ`. | `<button type="button" class="btn-mini" id="btn-cam-terminal">Svorkovnice Y/Δ</button>` |
| [DesktopUiController.ts:139-144](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L139-L144) | `<h3>Statická charakteristika M_e(n), I_line(n), M_load(n)</h3>` + legenda `M_e`, `M_load`, `I_line` | Anglické indexy `I_line`, `M_load` a podtržítka místo `<sub>`. | `<h3>Statická charakteristika <i>M</i><sub>e</sub>(<i>n</i>), <i>I</i><sub>1</sub>(<i>n</i>), <i>M</i><sub>zát</sub>(<i>n</i>)</h3>` + legenda `<i>M</i><sub>e</sub>`, `<i>M</i><sub>zát</sub>`, `<i>I</i><sub>1</sub>` |
| [DesktopUiController.ts:151](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L151) | `<span class="chart-legend">n(t), M_e(t), I_line(t), P_1(t)</span>` | Anglické `I_line` a ASCII podtržítka. | `<span class="chart-legend"><i>n</i>(<i>t</i>), <i>M</i><sub>e</sub>(<i>t</i>), <i>I</i><sub>1</sub>(<i>t</i>), <i>P</i><sub>1</sub>(<i>t</i>)</span>` |
| [DesktopUiController.ts:162-165](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L162-L165) | `<label>Motor (preset)` ... `<option value="${id}">${id}</option>` | Anglicismus `preset` a zobrazení syrového ID `siemens-1le1003-4kw` místo čitelného názvu motoru. | `<label>Typ motoru` ... `<option value="${id}">${loadPreset(id).preset.name}</option>` |
| [DesktopUiController.ts:186-188](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L186-L188) | `<option value="AC">AC 3fázové napájení</option>` / `<option value="OPEN">Odpojeno (OPEN)</option>` | Syrový interní stav `(OPEN)` a zkratka `AC`. | `<option value="AC">Trojfázové střídavé (AC)</option>` / `<option value="OPEN">Odpojeno (bez napájení)</option>` |
| [DesktopUiController.ts:193-194](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L193-L194) | `<option value="VFD_SCALAR_UF">Měnič U/f (boost 12 V)</option>` | Anglicismus `boost` a běžná mezera před `V`. | `<option value="VFD_SCALAR_UF">Měnič U/f (kompenzace U₀ = 12&nbsp;V)</option>` |
| [DesktopUiController.ts:199-200](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L199-L200) | `<option value="D">Trojúhelník D (k_conn = 1)</option>` / `<option value="Y">Hvězda Y (k_conn = 3)</option>` | Interní proměnná solveru `k_conn` v uživatelském výběru a nejednotné `D`/`Δ`. | `<option value="D">Trojúhelník (Δ)</option>` / `<option value="Y">Hvězda (Y)</option>` |
| [DesktopUiController.ts:204](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L204) | `<button type="button" class="btn btn-yd" id="btn-switch-yd">Přepnout Y → D</button>` | Sjednocení `D` $\to$ `Δ`. | `<button type="button" class="btn btn-yd" id="btn-switch-yd">Přepnout Y → Δ</button>` |
| [DesktopUiController.ts:206-208](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L206-L208) | `<label>Frekvence f_1: <strong id="freq-val">50,0 Hz</strong>` + `Pevná síť 50 Hz — pro řízení...` | Podtržítko `f_1`, pomlčka `—`, běžné mezery před `Hz`. | `<label>Frekvence statoru <i>f</i><sub>1</sub>: <strong id="freq-val">50,0&nbsp;Hz</strong>` + `Pevná síť 50&nbsp;Hz – pro řízení otáček přepněte na Měnič U/f` |
| [DesktopUiController.ts:210](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L210) | `<label>DC brzdný proud I_DC: <strong id="dc-val">12,0 A</strong>` | Podtržítko `I_DC`, běžná mezera před `A`. | `<label>Stejnosměrný brzdný proud <i>I</i><sub>DC</sub>: <strong id="dc-val">12,0&nbsp;A</strong>` |
| [DesktopUiController.ts:213](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L213) | `<label>Maření rekuperace` | Věcný protimluv při volbě `Rekuperace do sítě (AFE)` (energie se v AFE nemaří, nýbrž vrací do sítě). | `<label>Odvod energie při rekuperaci` |
| [DesktopUiController.ts:236](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L236) | `<label>Moment zátěže M_load: <strong id="load-val">26,2 Nm</strong>` | Anglický index `M_load`, běžná mezera před `Nm`. | `<label>Moment zátěže <i>M</i><sub>zát</sub>: <strong id="load-val">26,2&nbsp;Nm</strong>` |
| [DesktopUiController.ts:239](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L239) | `<label>Setrvačnost zátěže J_load: <strong id="inertia-val">0,089 kg·m²</strong>` | Anglický index `J_load` a zkrácené „Setrvačnost“ místo „Moment setrvačnosti“. | `<label>Moment setrvačnosti zátěže <i>J</i><sub>zát</sub>: <strong id="inertia-val">0,089&nbsp;kg·m²</strong>` |
| [DesktopUiController.ts:247](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L247) | `<option value="">— Vyberte díl —</option>` | Čtverčíkové pomlčky `—` místo `–`. | `<option value="">– Vyberte díl –</option>` |
| [DesktopUiController.ts:255](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L255) | `<h3>Měřicí tabulka (SI → provozní jednotky)</h3>` | Interní architektonická poznámka `SI → provozní jednotky` v nadpisu pro studenty. | `<h3>Měřicí přístroje a bilance veličin</h3>` |
| [DesktopUiController.ts:432](file:///Users/filip/Desktop/motor/src/ui/DesktopUiController.ts#L432) | `this.modePillEl.textContent = \`${OPERATING_MODE_LABELS_CS[telemetry.operatingMode]} (${telemetry.connection})\`;` | Vypisuje `(D)` místo sjednoceného `(Δ)`. | Mapovat `telemetry.connection === 'D' ? 'Δ' : 'Y'`. |
| [telemetryTable.ts:42](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L42), `100` | `{ key: 'uLine', label: 'U_line (v DC: U_DC)', unit: 'V' }` / `'U_DC [V]' : 'U_line [V]'` | Anglický identifikátor `U_line` a podtržítka. | `Sdružené napětí <i>U</i>` (při DC: `Svorkové napětí <i>U</i><sub>DC</sub>`) `[V]` |
| [telemetryTable.ts:43](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L43) | `{ key: 'uWinding', label: 'U_winding', unit: 'V' },` | Anglický identifikátor `U_winding`. | `Napětí vinutí <i>U</i><sub>f</sub>` `[V]` |
| [telemetryTable.ts:44-48](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L44-L48) | `f_1`, `n_0`, `n`, `s`, `f_2` | ASCII podtržítka a chybějící slovní popis pro studenty SPŠE. | `Frekvence sítě <i>f</i><sub>1</sub>`, `Synchronní otáčky <i>n</i><sub>0</sub>`, `Otáčky rotoru <i>n</i>`, `Skluz <i>s</i>`, `Frekvence rotoru <i>f</i><sub>2</sub>` |
| [telemetryTable.ts:49-50](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L49-L50) | `{ key: 'iLine', label: 'I_line', unit: 'A' }` / `{ key: 'iWinding', label: 'I_winding', unit: 'A' }` | Anglické identifikátory `I_line`, `I_winding`. | `Síťový proud <i>I</i><sub>1</sub>` (v DC: `Brzdný proud <i>I</i><sub>DC</sub>`) / `Proud vinutí <i>I</i><sub>f</sub>` |
| [telemetryTable.ts:51-53](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L51-L53) | `M_e`, `M_shaft`, `M_load` | Anglické `M_shaft`, `M_load` a podtržítka. | `Elektromagnetický moment <i>M</i><sub>e</sub>`, `Moment na hřídeli <i>M</i><sub>2</sub>`, `Moment zátěže <i>M</i><sub>zát</sub>` |
| [telemetryTable.ts:54-57](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L54-L57) | `P_1`, `P_mech_net`, `P_2_shaft`, `ΔP_celk` | Nevyjasněný rozdíl `P_mech_net` vs. `P_2_shaft`, zavádějící index `2` u zátěže a anglické identifikátory. | `Elektrický příkon <i>P</i><sub>1</sub>`, `Mechanický výkon na hřídeli <i>P</i><sub>2</sub>` *(+ tooltip)*, `Příkon zátěže <i>P</i><sub>zát</sub>` *(+ tooltip)*, `Celkové ztráty Δ<i>P</i><sub>celk</sub>` |
| [telemetryTable.ts:60-61](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L60-L61) | `E_spotřebovaná` / `E_rekuperovaná / E_zmařená brzda` | Jazykově chybná vazba `E_zmařená brzda` (nejde o zmařenou brzdu ani o mechanickou brzdu, ale o energii zmařenou v brzdném rezistoru) a podtržítka. | `Spotřebovaná el. energie <i>E</i><sub>odb</sub>` / `Rekuperovaná <i>E</i><sub>rek</sub> / v rezistoru <i>E</i><sub>rez</sub>` |
| [telemetryTable.ts:134-158](file:///Users/filip/Desktop/motor/src/ui/telemetryTable.ts#L134-L158) | `'Čistý export výkonu do sítě (P_1 &lt; 0)'`, `'Maření rekuperace v brzdném rezistoru (P_1 &lt; 0)'`, `'(P_1 ≥ 0)'`, `'Zásah omezovače otáček ω_limit'` | Anglicismus `export výkonu`, obrat `Maření rekuperace` a podtržítka `P_1`, `ω_limit`. | `'Rekuperace výkonu do sítě (<i>P</i><sub>1</sub> &lt; 0)'`, `'Maření energie v brzdném rezistoru (<i>P</i><sub>1</sub> &lt; 0)'`, `'(<i>P</i><sub>1</sub> ≥ 0)'`, `'Zásah omezovače otáček <i>ω</i><sub>lim</sub>'` |
| [partInfoCard.ts:17-19](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L17-L19) | `{ label: 'Celkové ztráty ΔP_celk', ... }`, `{ label: 'Reakční moment M_shaft', ... }`, `{ label: 'Stav stroje', value: t.operatingMode }` | **Chyba v UI:** `t.operatingMode` vypisuje syrový anglický enum (`MOTORING`, `STOPPED` atd.)! Dále anglické `M_shaft` a nepřesný název reakčního momentu při sepnuté brzdě. | `Celkové ztráty Δ<i>P</i><sub>celk</sub>`, `Moment na hřídeli <i>M</i><sub>2</sub>`, `OPERATING_MODE_LABELS_CS[t.operatingMode]` |
| [partInfoCard.ts:23-30](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L23-L30) | `` `${t.connection} (k_conn = ${t.k_conn})` ``, `'U_DC' : 'U_line'`, `'U_winding'`, `'I_line'`, `'I_winding'` | Interní proměnné `k_conn`, `U_line`, `U_winding`, `I_line`, `I_winding` v kartě svorkovnice. | `t.connection === 'D' ? 'Trojúhelník (Δ)' : 'Hvězda (Y)'`, `<i>U</i><sub>DC</sub>` / `Sdružené <i>U</i>`, `Napětí vinutí <i>U</i><sub>f</sub>`, `Síťový proud <i>I</i><sub>1</sub>`, `Proud vinutí <i>I</i><sub>f</sub>` |
| [partInfoCard.ts:35-39](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L35-L39) | `'Ztráty v železe ΔP_Fe'`, `'Frekvence f_1'`, `'Relativní tok ve mezeře'` | **Překlep:** chybná vokalizace předložky `ve mezeře` místo `v mezeře`; podtržítka `ΔP_Fe`, `f_1`. | `'Ztráty v železe Δ<i>P</i><sub>Fe</sub>'`, `'Frekvence statoru <i>f</i><sub>1</sub>'`, `'Relativní tok v mezeře <i>Φ</i>/<i>Φ</i><sub>N</sub>'` |
| [partInfoCard.ts:44-47](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L44-L47) | `'Fázový proud I_winding'`, `'Napětí cívky U_winding'`, `'Joulovy ztráty ΔP_Cu1'`, `'Synchronní otáčky n_0'` | Anglické `I_winding`, `U_winding`, nepřesné `cívky` místo `vinutí` (fázové vinutí tvoří více cívek), podtržítka. | `'Proud vinutí <i>I</i><sub>f</sub>'`, `'Napětí vinutí <i>U</i><sub>f</sub>'`, `'Joulovy ztráty statoru Δ<i>P</i><sub>Cu1</sub>'`, `'Synchronní otáčky <i>n</i><sub>0</sub>'` |
| [partInfoCard.ts:52-53](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L52-L53) | `'Výkon vzduchové mezery P_δ'`, `'Relativní tok B_s'` | Směšování magnetického toku ($\Phi$) se symbolem magnetické indukce ($B_s$); podtržítka. | `'Výkon vzduchové mezery <i>P</i><sub>δ</sub>'`, `'Relativní tok v mezeře <i>Φ</i>/<i>Φ</i><sub>N</sub>'` |
| [partInfoCard.ts:58-60](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L58-L60) | `'Rotorová frekvence f_2'`, `'Ztráty v kleci ΔP_Cu2'`, `'Elektromagnetický moment M_e'` | ASCII podtržítka. | `'Frekvence proudů rotoru <i>f</i><sub>2</sub>'`, `'Ztráty v kleci Δ<i>P</i><sub>Cu2</sub>'`, `'Elektromagnetický moment <i>M</i><sub>e</sub>'` |
| [partInfoCard.ts:65-68](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L65-L68) | `'Úhlová rychlost ω_m'`, `'Moment na hřídeli M_shaft'`, `'Zátěžný moment M_load'`, `'Výkon na hřídeli P_2_shaft'` | **Zavádějící označení:** `shaftLoadPowerW` ($M_{\mathrm{zát}}\omega_m$) je nazváno `Výkon na hřídeli P_2_shaft`, zatímco skutečný výkon motoru na hřídeli $P_2$ (`netMechanicalPowerW`) chybí! | Doplnit `'Výkon na hřídeli <i>P</i><sub>2</sub>'` (`netMechanicalPowerW`) a stávající řádek přejmenovat na `'Příkon zátěže <i>P</i><sub>zát</sub>'`; `<i>ω</i><sub>m</sub>`, `<i>M</i><sub>2</sub>`, `<i>M</i><sub>zát</sub>` |
| [partInfoCard.ts:74](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L74), `81-82`, `88` | `'Zátěžný moment M_load'`, `'Mechanické ztráty ΔP_mech,ztr'`, `'Ztrátový moment M_mech,ztr'` | Anglické `M_load`, podtržítka a na kartě jednoho ložiska neuvedeno, že jde o celkové mechanické a ventilační ztráty celého stroje. | `'Moment zátěže <i>M</i><sub>zát</sub>'`, `'Celkové mech. ztráty Δ<i>P</i><sub>mech</sub>'`, `'Ztrátový moment <i>M</i><sub>mech</sub>'` |
| [partInfoCard.ts:155](file:///Users/filip/Desktop/motor/src/ui/partInfoCard.ts#L155) | `<div class="part-card-assembly">${desc.assemblyLabel} · <code>${desc.id}</code></div>` | Zobrazuje interní anglické ID `stator_frame`, `end_shield_front` atd. | `<div class="part-card-assembly">${desc.assemblyLabel}</div>` |
| [formatters.ts:27](file:///Users/filip/Desktop/motor/src/ui/formatters.ts#L27) | `return cleaned.toFixed(digits).replace('.', ',');` | Záporná čísla dostávají spojovník `-` (`U+002D`) místo typografického minusu `−` (`U+2212`). | `return cleaned.toFixed(digits).replace('.', ',').replace('-', '−');` |
| [formatters.ts:68-75](file:///Users/filip/Desktop/motor/src/ui/formatters.ts#L68-L75) | `'Přímý rozběh (DOL, D)'`, `≈ 6,8× I_N`, `ΔP_Cu2`, `'Rozběh hvězda–trojúhelník (Y → D)'`, `přepnutí do D` | Nevysvětlená anglická zkratka `DOL`, nejednotné `D` vs. `Δ` a ASCII podtržítka (protože `scenario-summary` se plní přes `textContent`, lze přepnout na `innerHTML` s `<sub>` pro statické konstanty). | `'Přímý rozběh ze sítě (Δ)'`, `≈ 6,8× <i>I</i><sub>N</sub>`, `Δ<i>P</i><sub>Cu2</sub>`, `'Rozběh hvězda–trojúhelník (Y → Δ)'`, `přepnutí do Δ` |
| [formatters.ts:78-80](file:///Users/filip/Desktop/motor/src/ui/formatters.ts#L78-L80) | `title: 'Měnič U/f (rampa 0–80 Hz)'`, `...a boostem 12 V...` | Automatická rampa scénáře končí na `50 Hz` (`scenarios.ts:123`), nikoli na `80 Hz`; anglicismus `boostem`. | `title: 'Měnič U/f (rozběh 0–50 Hz, řízení do 80 Hz)'`, `...s kompenzací <i>U</i><sub>0</sub> = 12&nbsp;V. Po rozběhu na 50&nbsp;Hz zvyšte posuvníkem frekvenci až na 80&nbsp;Hz (oblast odbuzování)...` |
| [formatters.ts:90-95](file:///Users/filip/Desktop/motor/src/ui/formatters.ts#L90-L95) | `I_DC`, `(B_s stojí)`, `Y/D`, `f_1`, `J_load` | Anglické `J_load`, nejednotné `Y/D` a ASCII podtržítka. | `<i>I</i><sub>DC</sub>`, `(pole <i>B</i><sub>s</sub> stojí)`, `Y/Δ`, `<i>f</i><sub>1</sub>`, `<i>J</i><sub>zát</sub>` |
| [oscilloscopePanel.ts:135-141](file:///Users/filip/Desktop/motor/src/ui/oscilloscopePanel.ts#L135-L141) | `M_e:`, `I:`, `P_1:` na pevných souřadnicích `padL + 286 * dpr` | ASCII podtržítka; při šířce karty `< 400 CSS px` přesahuje popisek `P_1` pravý okraj plátna. | Vykreslit přes `drawLabelWithSubscripts` (`M_e`, `I_1`, `P_1`) a rozmístit proporcionálně `padL + k * 0.25 * plotW`. |
| [staticCharacteristicChart.ts:234](file:///Users/filip/Desktop/motor/src/ui/staticCharacteristicChart.ts#L234), `275` | `` `-${torqueLim} Nm` ``, `` `M_e = ... · I_line = ...` `` | Spojovník `-` místo `−`, anglické `I_line` a podtržítka na plátně. | `` `−${torqueLim}\u00A0Nm` ``, vykreslit s dolními indexy `M_e` a `I_1`. |
| [stroboscopeDetector.ts:53](file:///Users/filip/Desktop/motor/src/ui/stroboscopeDetector.ts#L53) | `` `⚠ Aliasing (~...): ... · snižte Slow-Motion na 0,05×–0,2×` `` | Anglicismy `Aliasing` a `Slow-Motion`. | `` `⚠ Stroboskopický jev (~${Math.round(this.smoothedFps)}\u00A0Hz): skutečně ${formatCz(shaftRpm, 0)}\u00A0min⁻¹ (${dir}) · nastavte zpomalení na 0,05×–0,20×` `` |
| [vrControlConsole.ts:72-83](file:///Users/filip/Desktop/motor/src/xr/vrControlConsole.ts#L72-L83) | `'START (AC)'`, `'STOP (OPEN)'`, `'Y ↔ D'`, `'Frekvence f_1'`, `'Zátěž M_load'`, `'Slow-Motion'` | Anglické `(OPEN)`, `M_load`, `Slow-Motion`, nejednotné `D` vs. `Δ` a podtržítka. | `'ZAPNOUT (AC)'`, `'VYPNOUT'`, `'Y ↔ Δ'`, `'Frekvence f_1'`, `'Zátěž M_zát'`, `'Zpomalení'` *(vykreslené přes `drawLabelWithSubscripts`)* |
| [vrControlConsole.ts:329-334](file:///Users/filip/Desktop/motor/src/xr/vrControlConsole.ts#L329-L334) | `'Ovládací pult — 3fázový asynchronní motor (VR)'` / `` `${tel.connection} · ${tel.supplyMode}` `` | **Chyba v UI:** `tel.supplyMode` vypisuje syrový enum `DC_INJECTION` a `OPEN` přímo na 3D pult! Pomlčka `—`. | `'Ovládací pult – trojfázový asynchronní motor (VR)'` / přeložit `supplyMode` na `'AC'` / `'DC brzdění'` / `'Odpojeno'` a `D` $\to$ `Δ`. |
| [vrControlConsole.ts:430-448](file:///Users/filip/Desktop/motor/src/xr/vrControlConsole.ts#L430-L448) | `n_0`, `I_1`, `f_1`, `M_e`, `P_1`, `M_s = ...` | ASCII podtržítka a nejednotná značka `M_s` pro moment na hřídeli (jinde `M_shaft`, správně `M_2`). | Vykreslit s dolními indexy a přejmenovat `M_s` na `M_2`. |
| [motorPartsCatalog.ts:26-158](file:///Users/filip/Desktop/motor/src/scene/motorPartsCatalog.ts#L26-L158) | `ΔP_celk`, `k_conn = 3`, `k_conn = 1`, `U_vinutí`, `ΔP_Fe`, `n_0 = 60·f_1/p`, `ΔP_Cu1`, `f_2 = \|s\|·f_1`, `M_e`, `ΔP_Cu2 = s·P_δ`, `M_shaft`, `M_mech_ztr`, `ΔP_mech,ztr`, `(IP20)` | Interní `k_conn`, `M_shaft`, nejednotné `M_mech_ztr` vs. `ΔP_mech,ztr`, podtržítka a u `fan_cover` nejednoznačné `(IP20)`. | V `partInfoCard.ts` formátovat indexy přes `<sub>`, odstranit `k_conn`, nahradit `M_shaft` $\to$ `M₂`, sjednotit `M_mech` / `ΔP_mech` a u krytu ventilátoru uvést `'Ochranný a směrový kryt (mřížka IP2X, motor IP55)'`. |
| [presetSchema.ts:106](file:///Users/filip/Desktop/motor/src/physics/presetSchema.ts#L106) | `` `...je ${(etaImplied * 100).toFixed(2)} %, zatímco štítkové eta_N je ${(ratedEfficiency * 100).toFixed(2)} % (odchylka ${(diff * 100).toFixed(2)} p. b. > 1,50 p. b.).` `` | **Smíšená tečka a čárka v jedné větě** (`89.12 %` vedle `1,50 p. b.`) + ASCII `eta_N`. (Text se propisuje do `#warning-banner`.) | Nahradit `.toFixed(2).replace('.', ',')` a `eta_N` $\to$ `η_N` (příp. formátovat na straně UI v `DesktopUiController.setPresetWarnings`). |
| [presetLoader.ts:25,31](file:///Users/filip/Desktop/motor/src/physics/presetLoader.ts#L25-L31) | `` `Neznámý motorový preset "${presetId}"...` `` | Anglicismus `preset` a anglické uvozovky `"..."` místo českých `„…“`. | `` `Neznámá sada parametrů motoru „${presetId}“...` `` |

### 5.3 Kontrola katalogu konstrukčních dílů (`motorPartsCatalog.ts`) a souladu s 3D scénou

Katalog v [motorPartsCatalog.ts](file:///Users/filip/Desktop/motor/src/scene/motorPartsCatalog.ts) (ř. 19–163) obsahuje přesně **13 položek** (`MOTOR_PART_IDS` v `MotorState.ts:77-91`), které beze zbytku odpovídají 13 uzlům v `buildMotorAssemblyRig()` (`motorGeometryBuilder.ts:118-735`) a 13 větvím v `partInfoCard.ts:10-91` (rotor je rozdělen na `rotor_assembly` a `rotor_cage`, čímž 13 položek pokrývá 12 funkčních konstrukčních celků):

1. `stator_frame` — *Kostra statoru (žebrovaná skříň s patkami)*, AlSi: 3D plášť + 20 chladicích žeber + 4 patky, nad `25 %` rozložení plynule zprůhledňuje. Nález v živých veličinách: syrový anglický enum `t.operatingMode` (`partInfoCard.ts:19`) a popisek `Reakční moment M_shaft` (`partInfoCard.ts:18`), který nezahrnuje moment přídržné brzdy při jejím sepnutí.
2. `terminal_box` — *Svorkovnice (U1–V1–W1 / W2–U2–V2, propojky Y/D)*: orientace svorek v `createTerminalPlateTexture()` (`W2–U2–V2` nahoře, `U1–V1–W1` dole) i přepínání 2 vodorovných můstků (Y) a 3 svislých můstků (D) v `motorGeometryBuilder.ts:309-331` odpovídá ČSN EN IEC 60034-8 i popisu v katalogu. Nález: interní `k_conn`, `U_line`, `U_winding`, `I_line`, `I_winding`.
3. `stator_core` — *Statorový svazek plechů s drážkami*, křemíková elektrotechnická ocel (~0,5 mm): 36 zubů, materiál i funkce správně. Nález: překlep `ve mezeře` v `partInfoCard.ts:38`.
4. `stator_windings` — *Statorové vinutí (fáze U, V, W)*, lakovaný/smaltovaný Cu vodič, izolace tř. F: 3 instancované sady s barvením podle `statorPhaseCurrentsInstantA`. Nález: `Napětí cívky U_winding` $\to$ přesněji `Napětí vinutí U_f`.
5. `rotor_assembly` — *Rotorový svazek plechů*: rotuje s $\theta_{\mathrm{rotor}}$ (`spinSpeedFactor = 1`). Nález: `Relativní tok B_s` v `partInfoCard.ts:53` zaměňuje tok a indukci.
6. `rotor_cage` — *Klec nakrátko (zkosené tyče a zkratovací kruhy)*, Al 99,5 %: 28 zkosených tyčí (`skewAngle = 0,2 rad`), 2 zkratovací kruhy a 24 chladicích křidélek, barveno skluzovou vlnou $\cos(p(\theta_{\mathrm{field}} - \theta_{\mathrm{rotor}} - \alpha_b))$. V popisu doplnit, že $\Delta P_{\mathrm{Cu2}} = s P_\delta$ platí v AC režimu (v DC brzdění platí $\Delta P_{\mathrm{Cu2}} = -P_{\mathrm{mech}}$).
7. `shaft` — *Hřídel rotoru s perem*, ocel `42CrMo4 / C45`: osazený hřídel + zvýrazněné pero (ve 3D mosazně žluté pro optické sledování otáčení). Nález: v `partInfoCard.ts:68` je příkon zátěže chybně označen jako `Výkon na hřídeli P_2_shaft` a chybí skutečný `P_2`.
8. `end_shield_front` — *Přední ložiskový štít (hnací strana DE)*, Al slitina: 6 šroubů, správně.
9. `end_shield_rear` — *Zadní ložiskový štít (nehnací strana NDE)*, Al slitina: správně (v `partInfoCard.ts:74` zobrazuje zátěžný moment shodně s předním štítem).
10. `bearing_front` — *Přední valivé kuličkové ložisko (DE)*, ocel `100Cr6`: vnější kroužek stojí (`offsetGroup`), 10 kuliček obíhá s klecí poloviční rychlostí (`spinSpeedFactor = 0,5`). V `partInfoCard.ts:81` upřesnit, že jde o celkové mechanické ztráty motoru.
11. `bearing_rear` — *Zadní valivé kuličkové ložisko (NDE)*, ocel `100Cr6`: shodně s předním ložiskem.
12. `cooling_fan` — *Vnější chladicí ventilátor*, `PA66-GF`: 10 radiálních (obousměrných) lopatek, odpovídá chlazení IC411.
13. `fan_cover` — *Kryt ventilátoru*, ocelový plech: v `assemblyLabel` (`motorPartsCatalog.ts:155`) upřesnit `(IP20)` na `(mřížka IP2X, motor IP55)`, aby nevznikl dojem, že celý uzavřený motor IC411 má krytí IP20.

---

## 6. Otevřené otázky, hypotézy a položky `NEOVĚŘENO`

1. **`NEOVĚŘENO` — Článkové porovnání s plným textem placené normy ČSN EN IEC 60034-28 a ČSN EN IEC 80000-6 ed. 2:** Topologie jednofázového T-schématu v ekvivalentní hvězdě s příčnou větví $R_{\mathrm{Fe}} \parallel jX_m$ za statorovou impedancí odpovídá standardnímu schématu T užívanému v literatuře k IEC 60034-28, avšak bez licencovaného plného textu norem nelze citovat konkrétní články ani posuzovat normativní požadavky zkušebních metod.
2. **`NEOVĚŘENO` — Skutečné vizuální zalamování a čitelnost na fyzickém monitoru a v headsetu Meta Quest 3:** Statickou analýzou souřadnic v `oscilloscopePanel.ts:135-141` bylo doloženo, že popisek `P_1` začíná na souřadnici `322 * dpr` a při šířce plátna pod `~400 CSS px` (běžné u dvoupodoknového rozvržení na `1280–1440 px` displeji) přesahuje pravý okraj plátna; skutečný vizuální vzhled v prohlížeči a čitelnost `CanvasTexture` (`1024 × 640`) v Meta Quest 3 však vyžadují přímou kontrolu na zařízení.
3. **Otevřená otázka k magnetické saturaci v DC brzdění a u $f_1 \approx 0{,}5\text{ Hz}$:** Magnetická saturace je explicitně mimo rozsah modelu (`README.md:96`). Při případném budoucím rozšíření by nelineární křivka $L_m(I_m)$ výrazně omezila teoretický nárůst stojícího toku v DC brzdění (`260 %` v D, `451 %` v Y při $\omega_m = 0$) i nárůst magnetizačního proudu při skalárním boostu u nízkých frekvencí.
4. **Otevřená otázka k původu štítkových poměrů referenčního motoru:** Soubor `siemens-1le1003-4kw.json` nese označení `"source": "reference-dataset-spse"`. Pro případné laboratorní srovnání se skutečným strojem ve školní laboratoři SPŠE by bylo vhodné přiložit katalogový list konkrétní výrobní řady Siemens 1LE1003-1BB22-2AA4.

---

## 7. Prioritizovaný plán úprav

### (a) Čistě textové, UI a dokumentační úpravy (bez zásahu do `src/physics/`)

1. **Priorita P1 — Oprava úniků syrových interních enumů a ID do UI:**
   - V `src/ui/partInfoCard.ts:19` nahradit `t.operatingMode` za `OPERATING_MODE_LABELS_CS[t.operatingMode]`.
   - V `src/xr/vrControlConsole.ts:334` nahradit syrové `tel.supplyMode` českým překladem (`AC` / `DC brzdění` / `Odpojeno`) a `D` $\to$ `Δ`.
   - V `src/ui/DesktopUiController.ts:164` zobrazovat v `<select id="sel-preset">` lidsky čitelný `preset.name` místo `id` a v `src/ui/partInfoCard.ts:155` skrýt interní `· <code>${desc.id}</code>`.
2. **Priorita P1 — České elektrotechnické značení veličin, `<sub>` indexy a vysvětlení $P_2$ vs. $P_{\mathrm{zát}}$:**
   - V `src/ui/telemetryTable.ts`, `src/ui/partInfoCard.ts`, `src/ui/DesktopUiController.ts` a `src/ui/formatters.ts` převést všechny popisky dle tabulky v kap. 5.2 (`U`, `U_f`, `I_1`, `I_f`, `M_e`, `M_2`, `M_zát`, `P_1`, `P_2`, `P_zát`, `E_odb`, `E_rek / E_rez`), vykreslovat dolní indexy přes `<sub>` a doplnit vysvětlující `title` k `P_2` a `P_zát` ($P_2 - P_{\mathrm{zát}} = J\,\omega_m\,\dot{\omega}_m$).
   - Opravit věcně chybné popisky `Maření rekuperace` (`DesktopUiController.ts:213`), `E_zmařená brzda` (`telemetryTable.ts:61`), `Výkon na hřídeli P_2_shaft` (`partInfoCard.ts:68`) a překlep `ve mezeře` (`partInfoCard.ts:38`).
   - Do `src/xr/vrControlConsole.ts`, `src/ui/oscilloscopePanel.ts` a `src/ui/staticCharacteristicChart.ts` doplnit bezalokační funkci `drawLabelWithSubscripts`, sjednotit `M_s` $\to$ `M_2`, `D` $\to$ `Δ` a upravit rozteče popisků v `oscilloscopePanel.ts:135-141`.
3. **Priorita P2 — Typografie a dokumentace `docs/physics.md`:**
   - V `src/ui/formatters.ts:27` převádět znaménko `-` na typografické `−` (`U+2212`), v UI řetězcích doplnit pevné mezery `\u00A0` před jednotky a `%`, sjednotit pomlčky na `–` (`U+2013`), v `DesktopUiController.setPresetWarnings` zformátovat případná čísla s desetinnou čárkou a v `motorPartsCatalog.ts:155` upřesnit `(mřížka IP2X, motor IP55)`.
   - V `docs/physics.md` doplnit vzorce pro `airGapFluxRatio` a `statorPhaseCurrentsInstantA` (`F-06`), zpřesnit popis $I_{1\mathrm{eq}}$ v §6 (`F-07`), podmínku `canBrakeHoldAtStandstill()` v §7 (`F-08`), integrál `E_mech_load` a předpoklad konstantního `J_load` v §8 (`F-04`) i poznámku k rozdělení $L_{1\sigma}/L_{2\sigma}'$ v §9 (`F-01`).

### (b) Případné volitelné zpřesnění fyziky a kalibrace (`src/physics/`, `scripts/calibratePreset.ts`)

1. **Volitelné Z1 (`MotorSimulator.ts`):** V `setConfig()` přebázovat `this.initialKineticEnergyJ += 0.5 * (newTotalJ - oldTotalJ) * omegaM * omegaM` při změně `loadInertiaKgM2` za chodu, aby `mechEnergyBalanceResidualJ` zůstal $< 10^{-3}\text{ J}$ i při interaktivním posuvu `J_load` (`F-04`).
2. **Volitelné Z2 (`equivalentCircuit.ts`):** V `solveDcInjectionBraking` zahrnout činitel odmagnetování rotorem $\sqrt{((R_{2c}')^2 + (\omega_e L_{2c}')^2) / \text{denom}}$ do `airGapFluxRatio` (`F-02`), zohlednit `nominalConnection` v `nominalFluxProxy` (`F-03`) a upravit práh odpojení na `frequencyHz <= LOW_FREQ_CUTOFF_HZ` (`F-05`).
3. **Volitelné Z3 (`operatingMode.ts`):** Pokrýt nadsynchronní brzdné pásmo $s \in [-0{,}001;\,0)$ při $|M_{\mathrm{shaft}}| \ge 0{,}8\text{ Nm}$ tak, aby nepropadávalo do `MOTORING` (`F-05`).
4. **Volitelné Z4 (`scripts/calibratePreset.ts` + preset):** Přidat vazbu $L_{1\sigma} / L_{2\sigma 0}' \ge 0{,}30$ pro fyzikálně vyváženější rozdělení rozptylových indukčností při zachování odchylek všech štítkových cílů pod `0,25 %` (`F-01`).
5. **Volitelné Z5 (`presetSchema.ts:106`):** Ve varovném hlášení validátoru formátovat procenta s desetinnou čárkou místo tečky.

---

## 8. Příloha: Úplný zdrojový kód nezávislého verifikačního skriptu v Pythonu 3

```python
#!/usr/bin/env python3
"""
Nezávislý referenční verifikační skript pro audit fyzikálně-matematického modelu
3fázového asynchronního motoru s kotvou nakrátko (ČSN EN IEC 60034).

Pravidla izolace a nezávislosti:
- Používá výhradně vestavěné moduly Pythonu 3 (cmath, math, json, pathlib, sys).
- Načítá výhradně číselné konstanty z src/physics/presets/siemens-1le1003-4kw.json.
- Neimportuje žádný kód ze src/physics/.
- Volitelně (pokud v pracovním adresáři v /tmp existuje ts_dump.json) porovná
  všechny referenční výsledky přímo proti equivalentCircuit.ts i MotorSimulator
  s tolerancí relativní odchylky 1e-9.
"""

import cmath
import json
import math
from pathlib import Path
import sys

SQRT2 = math.sqrt(2.0)
SQRT3 = math.sqrt(3.0)
TWO_PI = 2.0 * math.pi

SKIN_REF_HZ = 50.0
U_BOOST_V = 12.0
LOW_FREQ_CUTOFF_HZ = 0.05
LOW_FREQ_FADE_END_HZ = 0.50


def rpm_to_rad_s(rpm: float) -> float:
    return (rpm * TWO_PI) / 60.0


def load_preset_data(preset_path: Path) -> dict:
    with preset_path.open("r", encoding="utf-8") as f:
        return json.load(f)


def skin_rotor_params(circuit: dict, f_rotor_hz: float) -> tuple[float, float]:
    factor = math.sqrt(max(0.0, f_rotor_hz) / SKIN_REF_HZ)
    r2_p = circuit["r2Prime0Ohm"] * (1.0 + circuit["kR"] * factor)
    l2_p = circuit["l2SigmaPrime0H"] / (1.0 + circuit["kX"] * factor)
    return r2_p, l2_p


def mech_loss_torque(omega_m: float, nameplate: dict, circuit: dict) -> float:
    omega_n = nameplate["ratedOmegaMechRadS"]
    return (circuit["mechLossNominalW"] / omega_n) * (omega_m / omega_n)


def vfd_commanded_line_voltage(
    source_profile: str, u_cfg: float, u_boost: float, nameplate: dict, f1_hz: float
) -> float:
    if source_profile == "GRID_DIRECT":
        return u_cfg
    u_n = nameplate["ratedLineVoltageV"]
    f_n = nameplate["ratedFrequencyHz"]
    raw = u_boost + (u_n - u_boost) * (f1_hz / f_n)
    return min(u_n, max(0.0, raw))


def apply_low_freq_fade(u_cmd: float, f1_hz: float) -> float:
    if f1_hz < LOW_FREQ_CUTOFF_HZ:
        return 0.0
    if f1_hz < LOW_FREQ_FADE_END_HZ:
        alpha = (f1_hz - LOW_FREQ_CUTOFF_HZ) / (LOW_FREQ_FADE_END_HZ - LOW_FREQ_CUTOFF_HZ)
        return alpha * u_cmd
    return u_cmd


def solve_ac_t_circuit(
    preset: dict,
    k_conn: int,
    u_line_v: float,
    f1_hz: float,
    phase_seq: int,
    omega_m: float,
    theta_field_rad: float = 0.0,
) -> dict:
    np = preset["nameplate"]
    c = preset["circuit"]
    p = np["polePairs"]

    omega_sync = phase_seq * TWO_PI * f1_hz / p
    slip = (omega_sync - omega_m) / omega_sync
    if slip == 0.0:
        slip = 0.0
    f_rotor = abs(slip) * f1_hz

    r2_p, l2_p = skin_rotor_params(c, f_rotor)
    omega_el = TWO_PI * f1_hz

    z1 = complex(k_conn * c["r1Ohm"], omega_el * k_conn * c["l1SigmaH"])
    r_fec = k_conn * c["rFeOhm"]
    x_mc = omega_el * k_conn * c["lMH"]
    r2c = k_conn * r2_p
    x2c = omega_el * k_conn * l2_p

    # Nesingulární admitance rotorové větve Y_2'(s) = s / (R_2c' + j * s * X_2c')
    y2 = slip / complex(r2c, slip * x2c)
    y_gap = (1.0 / r_fec) + (1.0 / complex(0.0, x_mc)) + y2
    z_gap = 1.0 / y_gap
    z_tot = z1 + z_gap

    u_ln = complex(u_line_v / SQRT3, 0.0)
    i1 = u_ln / z_tot
    u_gap = u_ln - i1 * z1

    i_line = abs(i1)
    phi_i = cmath.phase(i1)
    u_gap_abs = abs(u_gap)

    p_delta = 3.0 * (u_gap_abs ** 2) * y2.real
    m_e = p_delta / omega_sync
    dp_cu1 = 3.0 * z1.real * (i_line ** 2)
    dp_fe = 3.0 * (u_gap_abs ** 2) / r_fec
    dp_cu2 = slip * p_delta
    p_mech = (1.0 - slip) * p_delta
    p1 = 3.0 * (u_ln * i1.conjugate()).real

    if i_line > 1e-12 and u_line_v > 1e-12:
        cos_phi = max(-1.0, min(1.0, p1 / (SQRT3 * u_line_v * i_line)))
    else:
        cos_phi = None

    u_winding = u_line_v if k_conn == 1 else u_line_v / SQRT3
    i_winding = i_line / SQRT3 if k_conn == 1 else i_line

    # Magnetický tok: poměr (E_winding / f_1) ku jmenovitému (U_lineN / f_1N)
    e_winding = u_gap_abs * math.sqrt(3.0 / k_conn)
    flux_ratio = (e_winding / f1_hz) / (np["ratedLineVoltageV"] / np["ratedFrequencyHz"])

    # Mechanické ztráty a čistý výkon na hřídeli
    m_loss = mech_loss_torque(omega_m, np, c)
    p_mech_loss = m_loss * omega_m
    m_shaft = m_e - m_loss
    p_mech_net = p_mech - p_mech_loss
    eta = (p_mech_net / p1) if (p1 > 0.0 and p_mech_net > 0.0) else None

    # Okamžité proudy fyzickými vinutími
    amp = SQRT2 * i_winding
    base_angle = p * theta_field_rad + phase_seq * phi_i
    i_inst = [
        amp * math.cos(base_angle),
        amp * math.cos(base_angle - TWO_PI / 3.0),
        amp * math.cos(base_angle - 2.0 * TWO_PI / 3.0),
    ]

    p1_sum = dp_cu1 + dp_fe + dp_cu2 + p_mech

    return {
        "omega_sync": omega_sync,
        "slip": slip,
        "f_rotor": f_rotor,
        "u_line": u_line_v,
        "u_winding": u_winding,
        "i_line": i_line,
        "i_winding": i_winding,
        "phi_i": phi_i,
        "u_gap_abs": u_gap_abs,
        "e_winding": e_winding,
        "flux_ratio": flux_ratio,
        "p1": p1,
        "p1_sum": p1_sum,
        "dp_cu1": dp_cu1,
        "dp_fe": dp_fe,
        "p_delta": p_delta,
        "dp_cu2": dp_cu2,
        "p_mech": p_mech,
        "p_mech_loss": p_mech_loss,
        "p_mech_net": p_mech_net,
        "m_e": m_e,
        "m_shaft": m_shaft,
        "cos_phi": cos_phi,
        "eta": eta,
        "i_inst": i_inst,
    }


def find_breakdown_python(preset: dict, k_conn: int, u_line_v: float, f1_hz: float) -> tuple[float, float]:
    omega_sync = TWO_PI * f1_hz / preset["nameplate"]["polePairs"]

    def torque_at_s(s: float) -> float:
        return solve_ac_t_circuit(preset, k_conn, u_line_v, f1_hz, 1, omega_sync * (1.0 - s))["m_e"]

    grid_n = 200
    slips = [10.0 ** (-4.0 + 4.0 * i / (grid_n - 1)) for i in range(grid_n)]
    vals = [torque_at_s(s) for s in slips]
    best_i = max(range(grid_n), key=lambda i: vals[i])
    a = slips[max(0, best_i - 1)]
    b = slips[min(grid_n - 1, best_i + 1)]
    phi = (math.sqrt(5.0) - 1.0) / 2.0
    for _ in range(60):
        c = b - phi * (b - a)
        d = a + phi * (b - a)
        if torque_at_s(c) > torque_at_s(d):
            b = d
        else:
            a = c
    s_mid = 0.5 * (a + b)
    return torque_at_s(s_mid), s_mid


def solve_dc_physical_3winding(preset: dict, k_conn: int, i_dc: float, omega_m: float) -> dict:
    """
    Nezávislé fyzikální odvození DC brzdění ze skutečné 3fázové sítě vinutí
    (R_w = 3*R_1, L_mw = 3*L_m, R_2w' = 3*R_2', L_2sw' = 3*L_2sigma')
    a stacionárního prostorového vektoru proudu v souřadnicích (alpha, beta).
    """
    np = preset["nameplate"]
    c = preset["circuit"]
    p = np["polePairs"]

    r_w = 3.0 * c["r1Ohm"]
    l_mw = 3.0 * c["lMH"]

    omega_er = p * omega_m
    f_r = abs(omega_er) / TWO_PI
    r2_p, l2_p = skin_rotor_params(c, f_r)
    r2_w = 3.0 * r2_p
    l2_w = 3.0 * l2_p

    if k_conn == 3:
        i_branches = [i_dc, -i_dc, 0.0]
        r_uv = 2.0 * r_w
        u_dc = r_uv * i_dc
        u_winding = u_dc / 2.0
        i_winding = i_dc
    else:
        i_branches = [(2.0 / 3.0) * i_dc, -(1.0 / 3.0) * i_dc, -(1.0 / 3.0) * i_dc]
        r_uv = (r_w * (2.0 * r_w)) / (r_w + 2.0 * r_w)
        u_dc = r_uv * i_dc
        u_winding = u_dc
        i_winding = (2.0 / 3.0) * i_dc

    dp_cu1 = sum(r_w * (ib ** 2) for ib in i_branches)
    p1 = u_dc * i_dc

    a_phasor = cmath.rect(1.0, TWO_PI / 3.0)
    i_s_vec = (2.0 / 3.0) * (
        i_branches[0] + a_phasor * i_branches[1] + (a_phasor ** 2) * i_branches[2]
    )

    if omega_m == 0.0 or i_dc == 0.0:
        i_r_vec = 0j
        m_e = 0.0
    else:
        l_rw = l_mw + l2_w
        i_r_vec = (1j * omega_er * l_mw / complex(r2_w, -omega_er * l_rw)) * i_s_vec
        psi_s_vec = l_mw * (i_s_vec + i_r_vec)
        m_e = 1.5 * p * (psi_s_vec.conjugate() * i_s_vec).imag

    p_mech = m_e * omega_m
    dp_cu2 = 1.5 * r2_w * (abs(i_r_vec) ** 2)

    i_s_nom_amp = (SQRT2 * np["ratedLineVoltageV"]) / (TWO_PI * np["ratedFrequencyHz"] * l_mw)
    flux_standstill_mmf = abs(i_s_vec) / i_s_nom_amp
    flux_true_airgap = abs(i_s_vec + i_r_vec) / i_s_nom_amp

    return {
        "f_rotor": f_r,
        "u_dc": u_dc,
        "u_winding": u_winding,
        "i_line": i_dc,
        "i_winding": i_winding,
        "i_branches": i_branches,
        "dp_cu1": dp_cu1,
        "p1": p1,
        "m_e": m_e,
        "p_mech": p_mech,
        "dp_cu2": dp_cu2,
        "flux_standstill_mmf": flux_standstill_mmf,
        "flux_true_airgap": flux_true_airgap,
    }


def rk4_dol_simulation_python(preset: dict, steps: int, dt: float = 0.0005, j_load: float = 0.089) -> dict:
    np = preset["nameplate"]
    c = preset["circuit"]
    j_tot = np["rotorInertiaKgM2"] + j_load
    m_load_set = 26.2

    y = [0.0] * 9

    def deriv(st: list[float]) -> list[float]:
        om = st[0]
        ac = solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, om, st[2])
        m_loss = mech_loss_torque(om, np, c)
        m_load = m_load_set * (om / np["ratedOmegaMechRadS"])
        d_om = (ac["m_e"] - m_loss - m_load) / j_tot
        p1 = ac["p1"]
        return [
            d_om,
            om,
            ac["omega_sync"],
            p1 if p1 > 0.0 else 0.0,
            -p1 if p1 < 0.0 else 0.0,
            0.0,
            ac["p_mech"],
            m_loss * om,
            m_load * om,
        ]

    for _ in range(steps):
        k1 = deriv(y)
        k2 = deriv([y[i] + 0.5 * dt * k1[i] for i in range(9)])
        k3 = deriv([y[i] + 0.5 * dt * k2[i] for i in range(9)])
        k4 = deriv([y[i] + dt * k3[i] for i in range(9)])
        for i in range(9):
            y[i] += (dt / 6.0) * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i])
        y[1] = y[1] % TWO_PI
        y[2] = y[2] % TWO_PI

    om = y[0]
    ac = solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, om, y[2])
    m_loss = mech_loss_torque(om, np, c)
    m_load = m_load_set * (om / np["ratedOmegaMechRadS"])
    d_om = (ac["m_e"] - m_loss - m_load) / j_tot
    p_mech_net = ac["p_mech"] - m_loss * om
    p2_shaft = m_load * om
    dyn_power = j_tot * om * d_om
    e_kin = 0.5 * j_tot * (om ** 2)
    residual = e_kin - (y[6] - y[7] - y[8])

    return {
        "omega_m": om,
        "theta_rotor": y[1],
        "theta_field": y[2],
        "e_in": y[3],
        "e_mech": y[6],
        "e_loss": y[7],
        "e_load": y[8],
        "e_kin": e_kin,
        "residual": residual,
        "p_mech_net": p_mech_net,
        "p2_shaft": p2_shaft,
        "dyn_power": dyn_power,
        "power_diff_err": abs((p_mech_net - p2_shaft) - dyn_power),
    }


def rel_err(a: float, b: float) -> float:
    denom = max(abs(a), abs(b), 1e-15)
    return abs(a - b) / denom


def main() -> None:
    root = Path(__file__).resolve().parent
    preset_path = root / "src/physics/presets/siemens-1le1003-4kw.json"
    if not preset_path.exists() and len(sys.argv) > 1:
        preset_path = Path(sys.argv[1])
    preset = load_preset_data(preset_path)

    ts_dump_path = root / "ts_dump.json"
    ts_dump = json.loads(ts_dump_path.read_text(encoding="utf-8")) if ts_dump_path.exists() else None

    omega_n = preset["nameplate"]["ratedOmegaMechRadS"]
    omega_sync_50 = TWO_PI * 50.0 / preset["nameplate"]["polePairs"]

    ac_cases = [
        {"id": "AC_NOM_D", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": omega_n, "thetaField": 0.7},
        {"id": "AC_NOM_Y", "kConn": 3, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": omega_n, "thetaField": 0.7},
        {"id": "AC_SYNC_S0", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": omega_sync_50, "thetaField": 0.3},
        {"id": "AC_START_D", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": 0.0, "thetaField": 0.0},
        {"id": "AC_START_Y", "kConn": 3, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": 0.0, "thetaField": 0.0},
        {"id": "AC_PLUG_POSSEQ", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": -100.0, "thetaField": 0.5},
        {"id": "AC_PLUG_NEGSEQ_D", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": -1, "omegaM": omega_n, "thetaField": 0.7},
        {"id": "AC_PLUG_NEGSEQ_Y", "kConn": 3, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": -1, "omegaM": omega_n, "thetaField": 0.7},
        {"id": "AC_OVERSYNC_LOSS_1500_6", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": rpm_to_rad_s(1500.6), "thetaField": 0.2},
        {"id": "AC_REGEN_1540", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "AC", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": rpm_to_rad_s(1540.0), "thetaField": 0.2},
        {"id": "VFD_10HZ", "kConn": 1, "sourceProfile": "VFD_SCALAR_UF", "supplyMode": "AC", "uCfg": 400.0, "f1": 10.0, "phaseSeq": 1, "omegaM": rpm_to_rad_s(280.0), "thetaField": 0.4},
        {"id": "VFD_80HZ", "kConn": 1, "sourceProfile": "VFD_SCALAR_UF", "supplyMode": "AC", "uCfg": 400.0, "f1": 80.0, "phaseSeq": 1, "omegaM": rpm_to_rad_s(2350.0), "thetaField": 0.4},
        {"id": "FADE_050HZ", "kConn": 1, "sourceProfile": "VFD_SCALAR_UF", "supplyMode": "AC", "uCfg": 400.0, "f1": 0.5, "phaseSeq": 1, "omegaM": 0.0, "thetaField": 0.0},
        {"id": "FADE_0275HZ", "kConn": 1, "sourceProfile": "VFD_SCALAR_UF", "supplyMode": "AC", "uCfg": 400.0, "f1": 0.275, "phaseSeq": 1, "omegaM": 0.0, "thetaField": 0.0},
        {"id": "FADE_005HZ", "kConn": 1, "sourceProfile": "VFD_SCALAR_UF", "supplyMode": "AC", "uCfg": 400.0, "f1": 0.05, "phaseSeq": 1, "omegaM": 0.0, "thetaField": 0.0},
        {"id": "CUTOFF_004HZ", "kConn": 1, "sourceProfile": "VFD_SCALAR_UF", "supplyMode": "AC", "uCfg": 400.0, "f1": 0.04, "phaseSeq": 1, "omegaM": 50.0, "thetaField": 0.0},
        {"id": "OPEN_COAST", "kConn": 1, "sourceProfile": "GRID_DIRECT", "supplyMode": "OPEN", "uCfg": 400.0, "f1": 50.0, "phaseSeq": 1, "omegaM": 100.0, "thetaField": 0.0},
    ]

    ts_ac_by_id = {r["tc"]["id"]: r for r in ts_dump["acResults"]} if ts_dump else {}

    print("=== 1. NEZÁVISLÝ PŘEPOČET AC REŽIMŮ V PYTHONU (A SROVNÁNÍ S TS) ===")
    for tc in ac_cases:
        if tc["supplyMode"] == "OPEN" or tc["f1"] < LOW_FREQ_CUTOFF_HZ:
            if tc["id"] in ts_ac_by_id:
                tel = ts_ac_by_id[tc["id"]]["tel"]
                assert tel["voltageLineRmsV"] == 0.0 and tel["electromagneticTorqueNm"] == 0.0
                assert tel["slip"] is None and tel["syncSpeedRadS"] is None
            print(f"{tc['id']:24s} | DE-ENERGIZED | U=0, I=0, M_e=0, slip=None, flux=0 -> OK")
            continue

        u_cmd = vfd_commanded_line_voltage(tc["sourceProfile"], tc["uCfg"], U_BOOST_V, preset["nameplate"], tc["f1"])
        u_eff = apply_low_freq_fade(u_cmd, tc["f1"])
        py = solve_ac_t_circuit(preset, tc["kConn"], u_eff, tc["f1"], tc["phaseSeq"], tc["omegaM"], tc["thetaField"])
        assert rel_err(py["p1"], py["p1_sum"]) < 1e-12

        err_str = "standalone"
        if tc["id"] in ts_ac_by_id:
            dac = ts_ac_by_id[tc["id"]]["directAc"]
            tel = ts_ac_by_id[tc["id"]]["tel"]
            errs = [
                rel_err(py["i_line"], dac["lineCurrentA"]),
                rel_err(py["i_line"], tel["currentLineRmsA"]),
                rel_err(py["i_winding"], tel["currentWindingRmsA"]),
                rel_err(py["u_winding"], tel["voltageWindingRmsV"]),
                rel_err(py["u_gap_abs"], dac["airGapVoltageV"]),
                rel_err(py["flux_ratio"], tel["airGapFluxRatio"]),
                rel_err(py["m_e"], dac["electromagneticTorqueNm"]),
                rel_err(py["m_e"], tel["electromagneticTorqueNm"]),
                rel_err(py["p1"], tel["electricalInputPowerW"]),
                rel_err(py["dp_cu1"], tel["statorCopperLossW"]),
                rel_err(py["dp_fe"], tel["coreLossW"]),
                rel_err(py["dp_cu2"], tel["rotorCopperLossW"]),
                rel_err(py["p_mech_net"], tel["netMechanicalPowerW"]),
                max(rel_err(py["i_inst"][j], tel["statorPhaseCurrentsInstantA"][j]) for j in range(3)),
            ]
            if py["cos_phi"] is not None:
                errs.append(rel_err(py["cos_phi"], tel["powerFactor"]))
            else:
                assert tel["powerFactor"] is None
            if py["eta"] is not None:
                errs.append(rel_err(py["eta"], tel["efficiency"]))
            else:
                assert tel["efficiency"] is None
            worst = max(errs)
            assert worst < 1e-9, f"Selhala tolerance 1e-9 u {tc['id']}: {worst}"
            err_str = f"maxRelErr={worst:.3e}"

        print(
            f"{tc['id']:24s} | s={py['slip']:+9.5f} | I_L={py['i_line']:7.4f} A | "
            f"M_e={py['m_e']:+8.4f} Nm | P_1={py['p1']:+9.3f} W | P_net={py['p_mech_net']:+9.3f} W | "
            f"flux={py['flux_ratio']:.5f} | cos={str(round(py['cos_phi'],4)) if py['cos_phi'] is not None else 'None':>7s} | "
            f"eta={str(round(py['eta']*100,2))+'%' if py['eta'] is not None else 'None':>7s} | {err_str}"
        )

    m_max_py, s_max_py = find_breakdown_python(preset, 1, 400.0, 50.0)
    print(f"BREAKDOWN_D              | s_max={s_max_py:.7f}, M_max={m_max_py:.6f} Nm")
    if ts_dump:
        bd_ts = ts_dump["breakdownD"]
        # M_max splňuje < 1e-9; argmax s_max hladkého extrému je v IEEE-754 podmíněn sqrt(eps) ~ 1.5e-8
        assert rel_err(m_max_py, bd_ts["torqueNm"]) < 1e-9
        assert rel_err(s_max_py, bd_ts["slip"]) < 1e-7

    print("\n=== 2. HLADKOST C^1 V s = 0 (A DIVERGENCE DRUHÉ DERIVACE C^2) ===")
    for h in [1e-4, 1e-6, 1e-8, 1e-10]:
        m_plus = solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, omega_sync_50 * (1.0 - h))["m_e"]
        m_zero = solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, omega_sync_50)["m_e"]
        m_minus = solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, omega_sync_50 * (1.0 + h))["m_e"]
        d_plus = (m_plus - m_zero) / h
        d_minus = (m_zero - m_minus) / h
        rel_c1 = abs(d_plus - d_minus) / abs(d_plus)
        d2_right = (
            solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, omega_sync_50 * (1.0 - 2.0 * h))["m_e"]
            - 2.0 * m_plus
            + m_zero
        ) / (h ** 2)
        print(f"h={h:.0e} | dM/ds(+)={d_plus:.6f} | dM/ds(-)={d_minus:.6f} | relDiff_C1={rel_c1:.3e} | d2M/ds2(right)={d2_right:.3e}")

    print("\n=== 3. CITLIVOST 1(a): SYMETRICKÉ ROZDĚLENÍ L_1sigma = L_2sigma' PŘI ZÁBĚRU (s=1, 400 V D) ===")
    c_orig = preset["circuit"]
    l1_orig = c_orig["l1SigmaH"]
    l20_orig = c_orig["l2SigmaPrime0H"]
    kx_orig = c_orig["kX"]
    l2_start_orig = l20_orig / (1.0 + kx_orig)
    l_tot_start = l1_orig + l2_start_orig

    preset_sym_start = json.loads(json.dumps(preset))
    preset_sym_start["circuit"]["l1SigmaH"] = 0.5 * l_tot_start
    preset_sym_start["circuit"]["l2SigmaPrime0H"] = (0.5 * l_tot_start) * (1.0 + kx_orig)

    s_orig = solve_ac_t_circuit(preset, 1, 400.0, 50.0, 1, 0.0)
    s_sym_start = solve_ac_t_circuit(preset_sym_start, 1, 400.0, 50.0, 1, 0.0)

    for label, l1v, l20v, sol in [
        ("Současný fit", l1_orig, l20_orig, s_orig),
        ("Sym. při s=1 (stejné L_σ,start)", 0.5 * l_tot_start, 0.5 * l_tot_start * (1.0 + kx_orig), s_sym_start),
    ]:
        l2_50 = l20v / (1.0 + kx_orig)
        print(
            f"{label:34s} | L1={l1v*1e3:6.3f} mH | L2'(50)={l2_50*1e3:6.3f} mH | "
            f"|U_gap|={sol['u_gap_abs']:7.3f} V | E_w={sol['e_winding']:7.3f} V | "
            f"dP_Fe={sol['dp_fe']:7.3f} W | flux={sol['flux_ratio']:.4f} | I_z={sol['i_line']:6.3f} A | M_z={sol['m_e']:6.3f} Nm"
        )
    print(
        f"Odchylka symetrického rozdělení vůči fitu: "
        f"|U_gap| = {s_sym_start['u_gap_abs'] - s_orig['u_gap_abs']:+.3f} V "
        f"({(s_sym_start['u_gap_abs'] - s_orig['u_gap_abs']) / s_orig['u_gap_abs'] * 100:+.2f} %), "
        f"dP_Fe = {s_sym_start['dp_fe'] - s_orig['dp_fe']:+.3f} W "
        f"({(s_sym_start['dp_fe'] - s_orig['dp_fe']) / s_orig['dp_fe'] * 100:+.2f} %)"
    )

    print("\n=== 4. NEZÁVISLÉ ODVOZENÍ DC BRZDĚNÍ (Y/D, I_DC = 12 A) ===")
    dc_cases = [
        ("DC_D_STANDSTILL", 1, 12.0, 0.0),
        ("DC_Y_STANDSTILL", 3, 12.0, 0.0),
        ("DC_D_50", 1, 12.0, 50.0),
        ("DC_Y_50", 3, 12.0, 50.0),
        ("DC_D_RATED", 1, 12.0, omega_n),
        ("DC_Y_RATED", 3, 12.0, omega_n),
        ("DC_D_NEG80", 1, 12.0, -80.0),
    ]
    ts_dc_by_id = {r["dc"]["id"]: r for r in ts_dump["dcResults"]} if ts_dump else {}
    for dc_id, k_c, i_dc, om in dc_cases:
        py_dc = solve_dc_physical_3winding(preset, k_c, i_dc, om)
        assert abs(py_dc["p_mech"] + py_dc["dp_cu2"]) < 1e-11
        err_str = "standalone"
        if dc_id in ts_dc_by_id:
            sol = ts_dc_by_id[dc_id]["sol"]
            tel = ts_dc_by_id[dc_id]["tel"]
            errs_dc = [
                rel_err(py_dc["u_dc"], sol["lineVoltageV"]),
                rel_err(py_dc["u_dc"], tel["voltageLineRmsV"]),
                rel_err(py_dc["u_winding"], tel["voltageWindingRmsV"]),
                rel_err(py_dc["i_line"], tel["currentLineRmsA"]),
                rel_err(py_dc["i_winding"], tel["currentWindingRmsA"]),
                rel_err(py_dc["dp_cu1"], tel["statorCopperLossW"]),
                rel_err(py_dc["m_e"], sol["electromagneticTorqueNm"]),
                rel_err(py_dc["m_e"], tel["electromagneticTorqueNm"]),
                rel_err(py_dc["dp_cu2"], tel["rotorCopperLossW"]),
                rel_err(py_dc["flux_standstill_mmf"], tel["airGapFluxRatio"]),
                max(rel_err(py_dc["i_branches"][j], tel["statorPhaseCurrentsInstantA"][j]) for j in range(3)),
            ]
            worst_dc = max(errs_dc)
            assert worst_dc < 1e-9
            err_str = f"maxRelErr={worst_dc:.3e}"
        print(
            f"{dc_id:16s} | k={k_c} | U_DC={py_dc['u_dc']:6.3f} V | U_w={py_dc['u_winding']:6.3f} V | "
            f"I_w={py_dc['i_winding']:5.2f} A | M_e={py_dc['m_e']:+8.4f} Nm | dP_Cu1={py_dc['dp_cu1']:6.2f} W | "
            f"dP_Cu2={py_dc['dp_cu2']:7.2f} W | flux_MMF={py_dc['flux_standstill_mmf']:.4f} vs flux_true={py_dc['flux_true_airgap']:.4f} | {err_str}"
        )

    print("\n=== 5. RK4 DYNAMIKA, VÝKONOVÁ BILANCE A ZMĚNA J_LOAD ZA CHODU ===")
    py_025 = rk4_dol_simulation_python(preset, 500)
    py_150 = rk4_dol_simulation_python(preset, 3000)
    print(
        f"RK4 t=0.25 s: omega_m={py_025['omega_m']:.10f} rad/s | "
        f"P_mech_net - P_2_shaft = {py_025['p_mech_net'] - py_025['p2_shaft']:.6f} W vs "
        f"J*omega*d(omega)/dt = {py_025['dyn_power']:.6f} W (absErr={py_025['power_diff_err']:.3e} W)"
    )
    j_before = preset["nameplate"]["rotorInertiaKgM2"] + 0.089
    j_after = preset["nameplate"]["rotorInertiaKgM2"] + 0.289
    e_kin_before = py_150["e_kin"]
    e_kin_after = 0.5 * j_after * (py_150["omega_m"] ** 2)
    res_after = e_kin_after - (py_150["e_mech"] - py_150["e_loss"] - py_150["e_load"])
    print(
        f"RK4 t=1.50 s před změnou J_load: J_tot={j_before:.3f}, omega_m={py_150['omega_m']:.6f} rad/s, "
        f"E_kin={e_kin_before:.6f} J, reziduum={py_150['residual']:+.6e} J"
    )
    print(
        f"RK4 t=1.50 s po setConfig(loadInertiaKgM2=0.289): J_tot={j_after:.3f}, omega_m={py_150['omega_m']:.6f} rad/s, "
        f"E_kin={e_kin_after:.6f} J, reziduum={res_after:+.6f} J (skok 1/2*dJ*omega^2 = {0.5*(j_after-j_before)*py_150['omega_m']**2:+.6f} J)"
    )
    if ts_dump:
        assert rel_err(py_025["omega_m"], ts_dump["dynamics"]["telAt025"]["omegaMechRadS"]) < 1e-12
        assert rel_err(res_after, ts_dump["dynamics"]["jChange"]["telAfterJChange"]["mechEnergyBalanceResidualJ"]) < 1e-12
        print("Shoda RK4 a skoku rezidua mezi Pythonem a MotorSimulator ověřena (< 1e-12).")


if __name__ == "__main__":
    main()
```
