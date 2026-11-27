# Fyzikální a matematický model 3fázového asynchronního motoru (ČSN EN IEC 60034)

## 1. Zdroj referenčního datasetu

Výchozí sada parametrů odpovídá čtyřpólovému asynchronnímu motoru **Siemens SIMOTICS GP 1LE1003-1BB22-2AA4** (IE3, 4 kW, 400 V D / 690 V Y, 50 Hz, $p = 2$). Protože ve složce `docs/specs/` není přiložen originální PDF katalogový list ani tovární měřicí protokol výrobce, je původ presetu v `src/physics/presets/siemens-1le1003-4kw.json` označen jako `"source": "reference-dataset-spse"`.

> [!NOTE]
> Úspěšný matematický fit parametrů T-schématu vůči štítkovým hodnotám (`objectiveResidual = 8.725e-6`, odchylky do `0,29 %`) potvrzuje vnitřní konzistenci modelu s cílovými hodnotami, **nikoli** experimentální ověření proti originálnímu zkušebnímu protokolu konkrétního kusu motoru.

---

## 2. Jednofázové náhradní schéma typu T (ČSN EN IEC 60034-28)

### 2.1 Topologie T-schématu a umístění $R_{\mathrm{Fe}}$

Model AC režimu vychází z přesného jednofázového náhradního schématu typu T:
- Statorová větev: $R_1 + j X_{1\sigma}$, kde $X_{1\sigma} = 2\pi f_1 L_{1\sigma}$.
- Příčná magnetizační větev za statorovou impedancí (na vnitřním napětí vzduchové mezery $\underline{U}_{\mathrm{gap}}$): **odpor ztrát v železe $R_{\mathrm{Fe}}$ zapojený paralelně k magnetizační reaktanci $j X_m$** ($X_m = 2\pi f_1 L_m$).
- Rotorová větev přepočtená na stator: $R_2'(f_2)/s + j X_{2\sigma}'(f_2)$ zapsaná v **nesingulární admitanční podobě** platné i pro $s = 0$:

$$
\underline{Y}_2'(s) = \frac{s}{R_{2c}' + j s X_{2c}'}, \qquad
\underline{Y}_{\mathrm{gap}}(s) = \frac{1}{R_{\mathrm{Fe},c}} + \frac{1}{j X_{m,c}} + \underline{Y}_2'(s), \qquad
\underline{Z}_{\mathrm{tot}}(s) = (R_{1c} + j X_{1c}) + \frac{1}{\underline{Y}_{\mathrm{gap}}(s)}
$$

Fázor síťového proudu je $\underline{I}_1 = \underline{U}_{\mathrm{LN}} / \underline{Z}_{\mathrm{tot}}(s)$ a napětí vzduchové mezery $\underline{U}_{\mathrm{gap}} = \underline{U}_{\mathrm{LN}} - \underline{I}_1 (R_{1c} + j X_{1c})$.

### 2.2 Konvence ekvivalentní hvězdy ($Y_{\mathrm{eq}}$) a přepínač Y/D ($k_{\mathrm{conn}}$)

Parametry uložené v presetu (`r1Ohm`, `l1SigmaH`, `rFeOhm`, `lMH`, `r2Prime0Ohm`, `l2SigmaPrime0H`) definují **ekvivalentní hvězdu při jmenovitém zapojení do trojúhelníku (D)**:
$$
\underline{Z}_{\star,\mathrm{D}} = \frac{\underline{Z}_{\mathrm{vinutí}}}{3}, \qquad k_{\mathrm{conn}} = \begin{cases} 1 & \text{pro zapojení D}, \\ 3 & \text{pro zapojení Y}. \end{cases}
$$

Všechny impedance T-schématu v AC i DC modelu se násobí faktorem $k_{\mathrm{conn}}$ ($R_{1c} = k_{\mathrm{conn}} R_1$, $L_{1c} = k_{\mathrm{conn}} L_{1\sigma}$ atd.), zatímco vstupní fázové napětí AC solveru je vždy fázové napětí napájecí soustavy $U_{\mathrm{LN}} = U_{\mathrm{line}} / \sqrt{3}$. Díky tomu:
- Velikost proudu $|\underline{I}_1|$ ze solveru je vždy přímo rovna skutečnému síťovému proudu $I_{\mathrm{line}}$.
- Skutečné veličiny jednoho fyzického vinutí v AC režimu jsou:
  - **Zapojení D ($k_{\mathrm{conn}} = 1$):** $U_{\mathrm{winding}} = U_{\mathrm{line}}$, $I_{\mathrm{winding}} = I_{\mathrm{line}} / \sqrt{3}$.
  - **Zapojení Y ($k_{\mathrm{conn}} = 3$):** $U_{\mathrm{winding}} = U_{\mathrm{line}} / \sqrt{3}$, $I_{\mathrm{winding}} = I_{\mathrm{line}}$.
- Při shodném skluzu $s$ a frekvenci $f_1$ klesne po přepnutí D $\to$ Y proud $I_{\mathrm{line}}$, příkon $P_1$, $\Delta P_{\mathrm{Cu1}}$, $\Delta P_{\mathrm{Fe}}$, $P_\delta$ i moment $M_e$ exaktně na **1/3**.

---

## 3. Vytlačování proudu v kleci rotoru (skinefekt) a hladkost v $s = 0$

Pro absolutní frekvenci rotorových proudů $f_{\mathrm{rotor}} \ge 0$ (v AC režimu $f_2 = |s|\,f_1$, v DC brzdění $f_r = \frac{p\,|\omega_m|}{2\pi}$) model používá bezrozměrnou parametrizaci:

$$
R_2'(f_{\mathrm{rotor}}) = R_{20}' \left(1 + k_R \sqrt{\frac{f_{\mathrm{rotor}}}{50}}\right), \qquad
L_{2\sigma}'(f_{\mathrm{rotor}}) = \frac{L_{2\sigma 0}'}{1 + k_X \sqrt{\frac{f_{\mathrm{rotor}}}{50}}}.
$$

V okolí synchronismu $s \to 0$ je hlavní člen elektromagnetického momentu úměrný $s / R_2'(s) \approx \frac{s}{R_{20}'}(1 - k_R \sqrt{|s| f_1 / 50})$. Člen $s \sqrt{|s|}$ má v bodě $s = 0$ spojitou hodnotu ($M_e(0) = 0$) i spojitou první derivaci:

$$
\left.\frac{\mathrm{d}}{\mathrm{d}s}\left(s\sqrt{|s|}\right)\right|_{s=0^\pm} = 0 \implies M_e(s) \in C^1(\mathbb{R}),
$$

avšak druhá derivace v $s = 0$ diverguje ($\propto 1/\sqrt{|s|}$), takže $M_e(s) \notin C^2$ v $s = 0$. Na otevřeném intervalu $s > 0$ (např. při rozběhu před dosažením synchronismu) bez průchodu nulou je funkce $M_e(s)$ hladká třídy $C^\infty$.

---

## 4. Mechanické ztráty, zákon $U/f$ a útlum u nulové frekvence

### 4.1 Mechanické a ventilační ztráty
Aby se odstranila neidentifikovatelnost mezi odporem ztrát v železe $R_{\mathrm{Fe}}$ a mechanickými ztrátami při kalibraci z jednoho pracovního bodu, jsou jmenovité mechanické ztráty zafixovány na $P_{\mathrm{mech,loss,nom}} = 60\text{ W}$ ($1{,}5\,\%\,P_N$). Ztrátový moment modelujeme lichým předpisem:

$$
M_{\mathrm{mech,loss}}(\omega_m) = \frac{P_{\mathrm{mech,loss,nom}}}{\omega_N}\,\frac{\omega_m}{\omega_N}, \qquad
P_{\mathrm{mech,loss}} = M_{\mathrm{mech,loss}}(\omega_m)\,\omega_m \ge 0.
$$

Moment je v $\omega_m = 0$ nulový, vždy působí proti směru otáčení a ztrátový výkon roste s $\omega_m^2$.

### 4.2 Zákon $U/f$ a oblast odbuzování (50–80 Hz)
- V režimu `GRID_DIRECT`: $U_{\mathrm{line,cmd}} = U_{\mathrm{configured}}$ (výchozí $400\text{ V}$).
- V režimu `VFD_SCALAR_UF` ($0 \le f_1 \le 80\text{ Hz}$):
  $$
  U_{\mathrm{line,cmd}}(f_1) = \min\!\left(U_{\mathrm{lineN}},\; U_{\mathrm{boost}} + (U_{\mathrm{lineN}} - U_{\mathrm{boost}})\frac{f_1}{f_{1N}}\right),
  $$
  s výchozím $U_{\mathrm{boost}} = 12\text{ V}$. Nad $f_{1N} = 50\text{ Hz}$ zůstává napětí zastropováno na $400\text{ V}$ (oblast odbuzování, magnetický tok klesá $\propto 1/f_1$ a moment zvratu $\propto (U/f_1)^2$).

### 4.3 Pořadí útlumu u nulové frekvence
1. Pro `OPEN` nebo `AC` s $f_1 < 0{,}05\text{ Hz}$ se AC solver nevolá; vrací se beznapěťový stav ($U = 0$, $I = 0$, $M_e = 0$, nedefinované $s, n_0, \cos\varphi, \eta = \text{null}$).
2. Pro $0{,}05\text{ Hz} \le f_1 < 0{,}5\text{ Hz}$ se nejprve vynásobí $U_{\mathrm{line,cmd}}$ faktorem $\alpha = (f_1 - 0{,}05) / 0{,}45$, získá se efektivní sdružené napětí $U_{\mathrm{line}} = \alpha\,U_{\mathrm{line,cmd}}$, a **teprve z něj** fázové napětí $U_{\mathrm{LN}} = U_{\mathrm{line}}/\sqrt{3}$. Tím nedochází ke skoku momentu na prahu $0{,}05\text{ Hz}$ ani $0{,}5\text{ Hz}$.

---

## 5. AC výkony, ztráty, účinnost a účiník ve všech kvadrantech

- Vzduchová mezera a moment: $P_\delta = 3 |\underline{U}_{\mathrm{gap}}|^2 \operatorname{Re}(\underline{Y}_2'(s))$, $M_e = P_\delta / \omega_{\mathrm{sync}}$, $\omega_{\mathrm{sync}} = \mathrm{phaseSequence} \cdot 2\pi f_1 / p$.
- Ztráty a výkony: $\Delta P_{\mathrm{Cu1}} = 3 R_{1c} I_{\mathrm{line}}^2$, $\Delta P_{\mathrm{Fe}} = 3 |\underline{U}_{\mathrm{gap}}|^2 / R_{\mathrm{Fe},c}$, $\Delta P_{\mathrm{Cu2}} = s P_\delta \ge 0$, $P_{\mathrm{mech}} = (1 - s) P_\delta = M_e \omega_m$.
- Činný příkon na svorkách je vyhodnocen přímo ze svorkových veličin $P_1 = 3 \operatorname{Re}(\underline{U}_{\mathrm{LN}}\underline{I}_1^*)$, což se algebraicky rovná $\Delta P_{\mathrm{Cu1}} + \Delta P_{\mathrm{Fe}} + P_\delta$.
- Čistý mechanický výkon na hřídeli: $P_{\mathrm{mech,net}} = P_{\mathrm{mech}} - P_{\mathrm{mech,loss}}$, $M_{\mathrm{shaft}} = M_e - M_{\mathrm{mech,loss}}$.
- Účiník $\cos\varphi = P_1 / (\sqrt{3} U_{\mathrm{line}} I_{\mathrm{line}})$ (oříznutý na $[-1, 1]$ kvůli zaokrouhlovacím chybám; v rekuperaci při $P_1 < 0$ nabývá záporných hodnot).
- Účinnost $\eta = P_{\mathrm{mech,net}} / P_1$ pouze pokud $P_1 > 0 \land P_{\mathrm{mech,net}} > 0$, jinak `null`.
- Relativní magnetický tok ve vzduchové mezeře (v `OPEN` nebo pro $f_1 < 0{,}05\text{ Hz}$ je roven `0`):
  $$
  \mathrm{airGapFluxRatio}_{\mathrm{AC}} = \frac{|\underline{U}_{\mathrm{gap}}|\,\sqrt{3 / k_{\mathrm{conn}}} / f_1}{U_{\mathrm{lineN}} / f_{1N}},
  $$
  kde čitatel vyjadřuje indukované napětí jednoho fyzického vinutí dělené frekvencí $f_1$ a jmenovatel $U_{\mathrm{lineN}} / f_{1N}$ ($400 / 50 = 8{,}0\text{ V/Hz}$) je jmenovitý vztažný poměr při jmenovitém zapojení D.
- Okamžité proudy fyzických fázových vinutí $[i_{wU}, i_{wV}, i_{wW}]$ (v `OPEN` rovny $[0, 0, 0]$):
  $$
  i_{wk} = \sqrt{2}\,I_{\mathrm{winding}}\cos\!\left(p\,\theta_{\mathrm{field}} + \mathrm{phaseSequence}\cdot\varphi_I - k\,\frac{2\pi}{3}\right), \qquad k \in \{0, 1, 2\},
  $$
  kde $\varphi_I = \arg(\underline{I}_1)$ je fázový posun proudu vůči vztažné ose fázového napětí (v modelu se mezi zapojením Y a Δ nevnáší dodatečný fázový skok $+\pi/6$ sdruženého napětí $\underline{U}_{UV}$ vůči $\underline{U}_{UN}$).

---

## 6. Odvození modelu DC brzdění (`DC_INJECTION`) pro D i Y

Stejnosměrný proud $I_{\mathrm{DC}} \ge 0$ teče mezi svorkami **U a V** (svorka W je rozpojená). V obou zapojeních platí při aplikaci konvence $k_{\mathrm{conn}}$:
- **Zapojení Y ($k_{\mathrm{conn}} = 3$):** Proud $I_{\mathrm{DC}}$ protéká sériově dvěma fyzickými fázovými vinutími ($Z_{\mathrm{winding}} = 3 Z_{\star,\mathrm{D}}$), tedy $i_U = +I_{\mathrm{DC}}$, $i_V = -I_{\mathrm{DC}}$, $i_W = 0$. Svorkové napětí je $U_{\mathrm{DC}} = 2 (3 R_1) I_{\mathrm{DC}} = 2 k_{\mathrm{conn}} R_1 I_{\mathrm{DC}}$; každé zatížené vinutí má $U_{\mathrm{winding}} = U_{\mathrm{DC}}/2$ a $I_{\mathrm{winding}} = I_{\mathrm{DC}}$.
- **Zapojení D ($k_{\mathrm{conn}} = 1$):** Proud $I_{\mathrm{DC}}$ se dělí mezi přímou větev U–V (odpor $R_w = 3 R_1$) a sériovou větev dvou zbývajících fází (odpor $2 R_w = 6 R_1$), tedy v poměru $2/3 : 1/3$. Výsledný ekvivalentní odpor mezi svorkami U–V je $R_{\mathrm{eq}} = (R_w \parallel 2 R_w) = \frac{2}{3} R_w = 2 R_1 = 2 k_{\mathrm{conn}} R_1$, takže $U_{\mathrm{DC}} = 2 k_{\mathrm{conn}} R_1 I_{\mathrm{DC}}$ a v nejzatíženějším vinutí teče $I_{\mathrm{winding}} = \frac{2}{3} I_{\mathrm{DC}}$ při $U_{\mathrm{winding}} = U_{\mathrm{DC}}$.

Pro efektivní hodnotu ekvivalentního fázového proudu jednofázového náhradního Y-schématu vychází v obou zapojeních shodně $I_{1\mathrm{eq}} = \sqrt{2/3}\,I_{\mathrm{DC}}$. Ztráty statoru jsou vždy $\Delta P_{\mathrm{Cu1}} = 3 R_{1c} I_{1\mathrm{eq}}^2 = 2 R_{1c} I_{\mathrm{DC}}^2 = P_1$. Okamžité proudy fyzických vinutí jsou při DC brzdění konstantní: $[+I_{\mathrm{DC}}, -I_{\mathrm{DC}}, 0]$ v zapojení Y ($k_{\mathrm{conn}} = 3$) a $[+\frac{2}{3}I_{\mathrm{DC}}, -\frac{1}{3}I_{\mathrm{DC}}, -\frac{1}{3}I_{\mathrm{DC}}]$ v zapojení D ($k_{\mathrm{conn}} = 1$).

Při elektrické úhlové rychlosti rotoru $\omega_e = p\,|\omega_m|$ ($f_r = \omega_e / (2\pi)$) a stojícím magnetickém poli v mezeře indukuje pohyb rotoru proudy o frekvenci $f_r$, pro které z ustáleného T-obvodu při $\omega_1 = 0$ plyne uzavřený nesingulární vztah brzdného momentu:

$$
M_{e,\mathrm{DC}}(\omega_m) = -\frac{3\,p^2\,R_{2c}'(f_r)\,L_{mc}^2\,I_{1\mathrm{eq}}^2\,\omega_m}{R_{2c}'(f_r)^2 + \big(\omega_e\,(L_{mc} + L_{2c}'(f_r))\big)^2},
$$

kde v $\omega_m = 0$ platí exaktně $M_{e,\mathrm{DC}}(0) = 0\text{ Nm}$ a mechanický výkon $P_{\mathrm{mech}} = M_{e,\mathrm{DC}}\,\omega_m \le 0$ se celý mění v rotorové Joulovy ztráty $\Delta P_{\mathrm{Cu2}} = -P_{\mathrm{mech}} \ge 0$. Protože všechny impedance $R_{2c}', L_{mc}, L_{2c}'$ rostou $k_{\mathrm{conn}}$-krát, má čitatel závislost $k_{\mathrm{conn}}^3$ a jmenovatel $k_{\mathrm{conn}}^2$: **při stejném svorkovém proudu $I_{\mathrm{DC}}$ dává zapojení Y přesně $3\times$ ($k_{\mathrm{conn}}$-krát) větší brzdný moment než zapojení D** (za cenu $3\times$ vyššího $U_{\mathrm{DC}}$ a $\Delta P_{\mathrm{Cu1}}$).

Poměrný magnetický tok ve vzduchové mezeře `airGapFluxRatio` v DC režimu zohledňuje demagnetizační stínění otáčející se klece rotoru proudovým děličem magnetizační větve T-schématu:

$$
k_{\mathrm{shield}}(\omega_m) = \left|\frac{\underline{I}_m}{\underline{I}_{1\mathrm{eq}}}\right| = \begin{cases} 1 & \text{pro } \omega_e = 0, \\[4pt] \dfrac{\sqrt{R_{2c}'(f_r)^2 + \big(\omega_e L_{2c}'(f_r)\big)^2}}{\sqrt{R_{2c}'(f_r)^2 + \big(\omega_e\,(L_{mc} + L_{2c}'(f_r))\big)^2}} & \text{pro } \omega_e > 0, \end{cases}
$$

takže statický tok se při otáčení rotoru násobí činitelem $k_{\mathrm{shield}}(\omega_m) \le 1$. Protože model nepoužívá nelineární magnetizační křivku (saturaci železa), roste teoretický tok v klidu ($\omega_e = 0$) lineárně s $I_{\mathrm{DC}}$ (pro výchozí $I_{\mathrm{DC}} = 12\text{ A}$ dává lineární extrapolace $260\,\%$ v D a $451\,\%$ v Y).

---

## 7. Zátěže, přídržná brzda, omezovač otáček a diskrétní události

1. **Zátěžné profily (`LoadProfileType`):**
   - `CONSTANT_PASSIVE`: $M_{\mathrm{load}}(\omega_m) = M_{\mathrm{set}}\tanh(\omega_m / 0{,}2)$
   - `LINEAR_VISCOUS`: $M_{\mathrm{load}}(\omega_m) = M_{\mathrm{set}}\,(\omega_m / \omega_N)$
   - `QUADRATIC_FAN`: $M_{\mathrm{load}}(\omega_m) = M_{\mathrm{set}}\,(\omega_m / \omega_N)(|\omega_m| / \omega_N)$
   - `ACTIVE_HOIST`: $M_{\mathrm{load}}(\omega_m) = M_{\mathrm{set}}$ (nezávisle na znaménku $\omega_m$, v rozsahu $-40$ až $+50\text{ Nm}$).
2. **Přídržná brzda (`holdingBrakeEnabled`):** Pod proudem se okamžitě uvolní (`deenergizedElapsedS = 0`). V beznapěťovém stavu zapadne po zpoždění $t_{\mathrm{brake,delay}} = 0{,}200\text{ s}$ (takže $40\text{ ms}$ stykačová prodleva při Y/D brzdu nezapne); výjimkou je `reset(0)` v beznapěťovém stavu (`OPEN`), kdy se brzda při splnění statické podmínky uzamkne okamžitě v $t = 0\text{ s}$. Při $|\omega_m| > 0{,}5\text{ rad/s}$ brzdí spojitým momentem $M_{\mathrm{brake}} = 100\tanh(\omega_m / 0{,}2)\text{ Nm}$; při poklesu $|\omega_m| \le 0{,}5\text{ rad/s}$ se hřídel diskrétně uzamkne ($\omega_m = 0$), pokud platí statická podmínka `canBrakeHoldAtStandstill()`: $|M_{\mathrm{load}}(\omega_m = 0)| \le M_{\mathrm{brake,max}}$ (pro `ACTIVE_HOIST` platí $M_{\mathrm{set}} \in [-40, 50]\text{ Nm}$, pro pasivní zátěže je $M_{\mathrm{load}}(0) = 0$).
3. **Bezpečnostní omezovač otáček:** $\omega_{\mathrm{limit}} = 1{,}25 \max(\omega_{\mathrm{syncN}}, 2\pi f_{1\max}/p) = 314{,}1593\text{ rad/s}$ ($\pm 3000\text{ min}^{-1}$ pro $f_{1\max} = 80\text{ Hz}, p = 2$).
4. **Účtování diskrétních zásahů (`discreteClampEnergyJ`):** Uzamčení přídržné brzdy i zásah omezovače $\omega_{\mathrm{limit}}$ mění $\omega_m$ mimo spojitou integraci RK4. Okamžitá změna kinetické energie $\Delta E_{\mathrm{kin}} = E_{\mathrm{kin,before}} - E_{\mathrm{kin,after}}$ se kumuluje do `discreteClampEnergyJ`. Na hladkých trajektoriích bez těchto zásahů platí `discreteClampEnergyJ === 0`.

---

## 8. Integrátor RK4, stavový vektor a energetická bilance

Integrátor používá kvazistacionární elektromagnetický model s pevným krokem $\Delta t = 0{,}5\text{ ms}$ (u VFD rampy se frekvence drží konstantní v rámci jednoho kroku — *zero-order hold*). 9prvkový stavový vektor uvnitř RK4 je:

$$
\mathbf{y} = \big[\omega_m,\; \theta_{\mathrm{rotor}},\; \theta_{\mathrm{field}},\; E_{\mathrm{elec,in}},\; E_{\mathrm{regen,out}},\; E_{\mathrm{brake,resistor}},\; E_{\mathrm{mech}},\; E_{\mathrm{mech,loss}},\; E_{\mathrm{mech,load}}\big]^\top.
$$

Protože derivace $\dot{E}_{\mathrm{elec,in}} = \max(0, P_1)$ není v $P_1 = 0$ diferencovatelná, test 4. řádu konvergence RK4 $O(\Delta t^4)$ se vyhodnocuje výhradně na spojité stavové proměnné $\omega_m(T)$ podél hladké akcelerace. Akumulátor $E_{\mathrm{mech,load}}$ integruje výkon `(loadTorqueNm + brakeTorqueNm) * omegaM` (tj. práci připojené zátěže i kluzného tření přídržné brzdy před jejím uzamčením). Na spojitém běhu bez diskrétních zásahů a při konstantním momentu setrvačnosti zátěže ($\dot{J}_{\mathrm{load}} = 0$) platí mechanická energetická bilance:

$$
\text{reziduum} = \big(E_{\mathrm{kin}}(t) - E_{\mathrm{kin}}(0)\big) - \big(E_{\mathrm{mech}} - E_{\mathrm{mech,loss}} - E_{\mathrm{mech,load}}\big), \qquad |\text{reziduum}| < 10^{-3}\text{ J}.
$$

---

## 9. Offline kalibrace a výsledky pro referenční dataset

Skript `scripts/calibratePreset.ts` minimalizuje součet čtverců relativních odchylek 7 cílů deterministickým multi-startem (48 Haltonových bodů $\times$ bounded Nelder–Mead + 4 lešticí restarty) s tvrdou vazbou $L_m \ge 5\max(L_{1\sigma}, L_{2\sigma 0}')$ a měkkou penalizací pro chod naprázdno ($I_0 \in [0{,}35;\,0{,}55]\,I_{\mathrm{lineN}}$, $\cos\varphi_0 \in [0{,}06;\,0{,}20]$) při pevném $P_{\mathrm{mech,loss,nom}} = 60\text{ W}$. Ze samotných svorkových štítkových bodů není rozdělení rozptylových indukčností $L_{1\sigma} / L_{2\sigma}'$ jednoznačně identifikovatelné (fit bez přídavné vazby na tento poměr určuje především jejich celkový součet v záběru).

### Kalibrované parametry (`siemens-1le1003-4kw.json`)

| Parametr | Hodnota [SI] | Dolní mez | Horní mez | `atBound` |
| --- | --- | --- | --- | --- |
| `r1Ohm` | `1.273047 Ω` | `0.05 Ω` | `5.0 Ω` | `false` |
| `l1SigmaH` | `0.8452768 mH` | `0.5 mH` | `50 mH` | `false` |
| `lMH` | `195.3132 mH` | `30 mH` | `600 mH` | `false` |
| `rFeOhm` | `1515.285 Ω` | `100 Ω` | `10000 Ω` | `false` |
| `r2Prime0Ohm` | `0.8381730 Ω` | `0.05 Ω` | `5.0 Ω` | `false` |
| `l2SigmaPrime0H` | `20.43148 mH` | `0.5 mH` | `50 mH` | `false` |
| `kR` | `0.5831907` | `0` | `5` | `false` |
| `kX` | `0.8800586` | `0` | `6` | `false` |
| `mechLossNominalW` | `60.0 W` | — | — | (pevná) |

- Odvozené veličiny: $I_0 = 3{,}7467\text{ A}$ ($47{,}43\,\%\,I_{\mathrm{lineN}}$), $\cos\varphi_0 = 0{,}0609$, skluz zvratu $s_{\max} = 0{,}27096$ ($n_{\max} = 1093{,}56\text{ min}^{-1}$), `anyAtBound = false`, `objectiveResidual = 8.725018e-6`.
- Srovnání s cíli: $M_{\mathrm{shaft,N}} = 26{,}1237\text{ Nm}$ ($-0{,}148\,\%$ vůči $26{,}1625\text{ Nm}$, $-0{,}291\,\%$ vůči $26{,}2\text{ Nm}$), $I_{\mathrm{lineN}} = 7{,}9117\text{ A}$ ($+0{,}148\,\%$), $\eta_N = 88{,}73\,\%$ ($+0{,}148\,\%$), $\cos\varphi_N = 0{,}8212$ ($+0{,}148\,\%$), $M_{\max} = 81{,}2200\text{ Nm}$ ($0{,}000\,\%$), $M_z = 65{,}5000\text{ Nm}$ ($0{,}000\,\%$), $I_z = 53{,}7200\text{ A}$ ($0{,}000\,\%$).
