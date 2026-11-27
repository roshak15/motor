# Architektura aplikace `motor-sim`

Tento dokument popisuje vrstvenou architekturu simulátoru 3fázového asynchronního motoru s kotvou nakrátko, datové toky v hlavní animační smyčce, 3D scénu v Three.js a WebXR integraci pro **Meta Quest 3**.

---

## 1. Vrstvy a jednosměrný tok dat

```text
src/contracts/MotorState.ts          (nulové závislosti, čisté SI kontrakty)
          ▲
          │ importují všechny vrstvy
          ├───────────────────────────┬──────────────────────────┐
          │                           │                          │
   src/physics/                 src/scene/                  src/xr/
 (MotorSimulator, RK4,       (MotorSceneController,      (XrSessionManager,
  T-schéma, Zod presety)      3D geometrie, B_s,          XrRigController,
          ▲                   tok výkonu, audit)          GrabScale, 3D pult)
          │                           ▲                          ▲
          └─────────────┬─────────────┴──────────────────────────┘
                        │
                    src/main.ts  ◄──►  src/ui/ (DesktopUiController, grafy,
                 (animační smyčka,             osciloskop, LiveControlSynchronizer,
                  pagehide/bfcache)            labelsCs.ts, formatters.ts)
```

- **`src/contracts/MotorState.ts`**: Definuje `SimulationConfig`, `MotorTelemetryState`, `Rk4StateVector`, `ConnectionFactor` (`1 | 3`) a rozhraní pro presety. Nezávisí na žádné externí knihovně ani prohlížečovém API.
- **`src/physics/`**: Čistý deterministický výpočetní engine bez DOM a bez Three.js. `MotorSimulator` přijímá `Partial<SimulationConfig>` přes `setConfig()`, deleguje automatizaci na `ScenarioController` (s prioritou ručních zásahů uživatele) a vyhodnocuje elektrický stav (`equivalentCircuit.ts`), moment zátěže (`loadProfiles.ts`), klasifikaci režimu (`operatingMode.ts`) a 9prvkovou integraci (`Rk4Integrator`).
- **`src/scene/`**, **`src/xr/`**, **`src/ui/`**: Konzumují neměnný snímek `MotorTelemetryState` (v SI jednotkách). Převody na provozní jednotky (`min⁻¹`, `kW`, `kJ`, `%`) a české formátování provádí výhradně `src/ui/formatters.ts` se slovníkem `src/ui/labelsCs.ts`.

---

## 2. Hlavní smyčka, pevný akumulátor RK4 a životní cyklus

### 2.1 Pevný časový akumulátor RK4 (`src/main.ts`)

Animační smyčka `renderer.setAnimationLoop` odděluje proměnný snímkový krok displeje (`realDtS`) od pevného integračního kroku fyziky (`simDt = 0,5 ms`):

1. `realDtS` je omezen shora na `0,05 s` (`50 ms`), aby přepnutí záložky prohlížeče nebo lag spike nezpůsobily „spirálu smrti“.
2. Do `accumulatorS` se přičte `realDtS * cfg.timeScale` (podpora *Slow-Motion* `0,02×–1,00×`).
3. Dokud `accumulatorS >= simDt` a počet podkroků nedosáhl `maxSubstepsPerFrame = 200`, volá se `simulator.step()`. Při dosažení limitu `200` podkroků se přebytek v `accumulatorS` vynuluje.
4. Na desktopu (`!renderer.xr.isPresenting`) se DOM HUD a grafy překreslují s omezením na `~20 Hz` (`50 ms`), zatímco vzorky do kruhového bufferu osciloskopu (`OscilloscopePanel`) proudí každý snímek.

### 2.2 `LiveControlSynchronizer` a `dispose()` s ochranou `bfcache`

- **`LiveControlSynchronizer` (`src/ui/DesktopUiController.ts`)**: Při 20Hz obnově HUD promítá změny vyvolané automatem scénářů (`YD_START`, `PLUGGING_REVERSE`, `DC_INJECTION_STOP`) nebo 3D VR pultem zpět do desktopových prvků (`#sel-supply`, `#sel-conn`, `#sel-load-profile`, `#chk-reverse`, `#chk-auto-zero`, `#chk-brake`, frekvence, napětí). U rozbalovacích `<select>` prvků hlídá aktivní interakci (`pointerdown`/`focus`/`blur`/`change`), aby nedošlo k přepsání rozbalené nabídky pod rukou uživatele.
- **Životní cyklus `dispose()` a `bfcache` (`bindPageHideCleanup` v `src/main.ts`)**: Na události `pagehide` se kontroluje `event.persisted`. Pokud prohlížeč ukládá stránku do *back/forward cache* (`persisted === true`), uvolnění se přeskočí. Při skutečném opuštění stránky (`persisted === false`) se jednorázově zavolá `dispose()` nad `[xrSession, xrRig, vrConsole, ui, sceneController]` — odpojí se DOM listenery, `ResizeObserver` v grafech, XR listenery, geometrie, materiály, textury i `PMREMGenerator` / `RoomEnvironment`.

---

## 3. 3D scéna v Three.js (`src/scene/`)

### 3.1 Hierarchie `offsetGroup -> spinGroup -> mesh` pro *Exploded View*

Každý ze 13 vybratelných dílů (`MOTOR_PART_IDS`, pokrývajících 12 konstrukčních celků) v `motorGeometryBuilder.ts` je sestaven do dvou vnořených skupin pod `motorRoot`:

- **`offsetGroup`**: Nese axiální/radiální posun při rozložení motoru (*Exploded View* `0–100 %`). Nad `25 %` rozložení se kostra statoru plynule zprůhledňuje (`opacity` klesá na `0,22`), aby byl vidět vzduchový prostor, vinutí a klec rotoru.
- **`spinGroup`** (dítě `offsetGroup`): Rotuje podle `telemetry.thetaRotorRad * desc.spinSpeedFactor`. Díky oddělení skupin lze motor plynule rozkládat i skládat **za plného chodu** bez ovlivnění osy rotace.
- **`mesh` / `InstancedMesh`**: Vlastní geometrie dílů označkovaná `userData['partId']` pro raycasting.

### 3.2 Konstrukční a vizuální standardy scény

- **Pravotočivá soustava otáčení kolem `+X`:** Osa hřídele leží na ose `+X` (pohonná strana DE směřuje do `+X`, ventilátor NDE do `-X`). Rotace se aplikuje na `spinGroup.rotation.x = thetaRotorRad` (`+1` sled fází = kladné otáčky kolem `+X`).
- **5stupňová souosá hřídel:** `createSteppedShaftGeometry` v `motorGeometryBuilder.ts` modeluje 5 souosých průměrů (zadní konec pro ventilátor, sedla ložisek NDE/DE, zesílený střed pod paketem rotoru a výstupní čep DE `r = 0,012 m` s mosazným perem).
- **Osvětlení a PBR (`MotorSceneController.ts`):** Jednorázově vygenerované `PMREMGenerator` + `RoomEnvironment` poskytuje realistické kovové odlesky bez dalších draw calls (doplněno směrovým a výplňovým světlem bez nákladných shadow map).
- **Rozpočet výkonu:** Celá scéna při 100 % rozložení včetně 3D VR pultu a XR rukou má `60` draw calls (limit `< 150`) a `27 868` trojúhelníků (limit `< 400 000`).

---

## 4. WebXR vrstva pro Meta Quest 3 (`src/xr/`)

- **`XrSessionManager`**: Vyžaduje `immersive-vr` s referenčním prostorem `local-floor` a volitelnými funkcemi `hand-tracking` a `layers`. Při vstupu nastavuje `renderer.xr.setFoveation(1.0)` a na desktopu bez headsetu tiše selže bez chyby.
- **`MotorSceneController` a `sessionend` resize**: Během aktivní XR relace (`isPresenting === true`) metoda `resize()` nezasahuje do WebXR framebufferu. Po ukončení relace listener na `renderer.xr` (`sessionend`) automaticky zavolá `resize()`, obnoví `camera.aspect` a synchronizuje desktopové ovládací prvky s případnými změnami z VR pultu.
- **Sledování rukou a `PinchDetector` (`xrGrabScaleController.ts`)**: Hysterezní detektor gesta *pinch* spíná při vzdálenosti palce a ukazováčku `< 20 mm` (`PINCH_ENGAGE_M = 0.02`) a uvolňuje při `> 32 mm` (`PINCH_RELEASE_M = 0.032`); ztráta trackingu okamžitě uvolní stisk. Stejné rozhraní `XrHandInput` obsluhuje i ovladače Touch Plus (Trigger pro paprsek pultu, Squeeze/Grip pro uchopení motoru).
- **6DoF uchopení a obouruční škálování (`GrabScaleController`)**:
  - **1 ruka:** Plné 6DoF uchopení a otáčení motoru bez alokací.
  - **2 ruce:** Plynulé škálování kolem středu mezi rukama v rozmezí **`0,25×–3,5×`** (`XR_SCALE_MIN` až `XR_SCALE_MAX`). Při výpadku trackingu jedné ruky se `GrabScaleController` plynule přechytí (*re-anchoring*) na zbývající ruku bez skoku polohy či měřítka.
- **3D VR pult (`VrControlConsole`)**: Interaktivní panel umístěný před uživatelem (`[0, 0.95, -0.42] m`, náklon `-0,65 rad`), vykreslovaný do jediné `CanvasTexture` (`1024 × 640 px`) s omezovačem překreslení **`12 Hz`** (`CONSOLE_REDRAW_HZ = 12`, `ConsoleRedrawThrottle`), aby nezatěžoval mobilní GPU Questu 3.
