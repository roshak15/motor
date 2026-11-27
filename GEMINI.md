# Instrukce pro AI agenty (`motor-sim`)

Před jakoukoli úpravou kódu v tomto repozitáři si povinně přečti hlavní předávací kontext v [`docs/AI_HANDOVER.md`](docs/AI_HANDOVER.md) a podrobnou specifikaci matematického modelu v [`docs/physics.md`](docs/physics.md). Architektonické vazby mezi vrstvami popisuje [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Závazná pravidla pro všechny změny

1. **Jednotky v kontraktech a fyzikálním jádru:**
   - V `src/contracts/` a `src/physics/` používej **výhradně základní SI jednotky** (`rad/s`, `rad`, `Nm`, `W`, `V`, `A`, `Hz`, `J`, `s`, `kg·m²`, `Ω`, `H`).
   - Nikdy neměň SI jednotky v `src/contracts/MotorState.ts` ani ve struktuře `MotorPreset`.
   - Převody na provozní jednotky (`min⁻¹`, `kW`, `kJ`, `%`) a české formátování patří výhradně do `src/ui/` (včetně `src/ui/formatters.ts` sdíleného s 3D VR pultem).
   - Nedefinované veličiny (`slip`, `syncSpeedRadS`, `powerFactor`, `efficiency`) musí v neplatných režimech vracet striktně `null`, nikdy `NaN` ani skrytou `0`.

2. **Typová přísnost a oddělení vrstev:**
   - **Přísný zákaz `any`** v celém repozitáři (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`).
   - `src/physics/` a `src/contracts/` nesmí importovat DOM API ani `three`.
   - České názvy režimů, scénářů a tooltipy udržuj centralizovaně v `src/ui/labelsCs.ts`.
   - V DOM zachovej `value="D"` a `value="Y"` u přepínače zapojení (`#sel-conn`); statické šablony s `<sub>` odděluj od dynamických zápisů přes `textContent`.

3. **Výkon a rozpočet pro Meta Quest 3:**
   - **Přísný zákaz per-frame alokací** (`new THREE.Vector3`, `.clone()`, dočasné objekty nebo pole) uvnitř `setAnimationLoop` a bloků `// @per-frame-begin` … `// @per-frame-end`.
   - Udržuj scénu hluboko pod rozpočtovými limity `< 150` draw calls a `< 400 000` trojúhelníků.

4. **Testy, zdokumentované vlastnosti a povinné ověření:**
   - **Zákaz snižovat tolerance** nebo oslabovat asserty v `tests/motorPhysics.test.ts` i v ostatních testovacích sadách:
     - `tests/desktopUiSync.test.ts` (synchronizace UI a focus/blur),
     - `tests/lifecycleCleanup.test.ts` (`sessionend`, `ResizeObserver`, `bfcache`),
     - `tests/sceneBudget.test.ts` (rozpočet Quest 3 a zero-alloc),
     - `tests/terminologyAndUiText.test.ts` (česká terminologie SPŠE a typografie).
   - Na vědomě zdokumentované vlastnosti `A1-F04`, `A2-F01`, `A2-F04` a `A2-F05` (popsané v `docs/AI_HANDOVER.md`) bez výslovného zadání nesahej.
   - Každou úpravu kódu na závěr povinně ověř kompletní trojicí kontrol:

```bash
npm test && npx tsc --noEmit && npm run build
```

## Další užitečné příkazy a odkazy

- `npm run dev -- --host` — lokální HTTPS vývojový server pro desktop i Meta Quest 3 (`adb reverse tcp:5173 tcp:5173`).
- `npm run calibrate` — deterministická rekalibrace parametrů T-schématu ze štítkových hodnot (`scripts/calibratePreset.ts`).
- Didaktický kontext pro SPŠE a zadání laboratorních úloh: [`docs/METODIKA_SPSE.md`](docs/METODIKA_SPSE.md).
- Historie auditních nálezů: [`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md) a [`docs/PHYSICS_AND_TEXT_AUDIT.md`](docs/PHYSICS_AND_TEXT_AUDIT.md).
