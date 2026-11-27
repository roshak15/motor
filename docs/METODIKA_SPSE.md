# Laboratorní metodika a pracovní list (SPŠE): Trojfázový asynchronní motor s kotvou nakrátko

**Předmět:** Elektrické stroje a přístroje (ESP) / Laboratorní měření  
**Cílová skupina:** 3.–4. ročník SPŠE (obory Elektrotechnika, Automatizace, Energetika)  
**Časová dotace:** 45 min (zkrácená varianta – výběr 2–3 úloh) nebo 90 min (plné laboratorní cvičení – všech 5 úloh)  
**Vybavení:** PC s webovým prohlížečem (klávesnice + myš) a volitelně headset **Meta Quest 3** (WebXR – ovladače Touch Plus nebo sledování rukou *Hand Tracking*)

---

## 1. Referenční motor v simulaci

Simulace vychází z parametrů průmyslového čtyřpólového asynchronního motoru s kotvou nakrátko **Siemens SIMOTICS GP 1LE1003-1BB22-2AA4** (třída účinnosti IE3, chlazení IC411, norma ČSN EN IEC 60034):

| Štítkový parametr | Značka | Hodnota |
| --- | --- | --- |
| Jmenovitý mechanický výkon | $P_N$ | $4{,}0\text{ kW}$ |
| Jmenovité sdružené napětí / zapojení | $U_N$ | $400\text{ V}\ (\Delta)\ /\ 690\text{ V}\ (\mathrm{Y})$ |
| Jmenovitá frekvence | $f_{1N}$ | $50\text{ Hz}$ |
| Počet pólových dvojic / pólů | $p\ /\ 2p$ | $2\ /\ 4$ |
| Synchronní / jmenovité otáčky | $n_0\ /\ n_N$ | $1500\text{ min}^{-1}\ /\ 1460\text{ min}^{-1}$ |
| Jmenovitý síťový proud (v $\Delta$) | $I_{1N}$ | $7{,}9\text{ A}$ |
| Jmenovitý moment na hřídeli | $M_{2N}$ | $26{,}2\text{ Nm}$ |
| Jmenovitá účinnost / účiník | $\eta_N\ /\ \cos\varphi_N$ | $88{,}6\,\%\ /\ 0{,}82$ |
| Záběrový proud / záběrový moment (v $\Delta$) | $I_z / I_N\ /\ M_z / M_N$ | $6{,}8\times\ (53{,}7\text{ A})\ /\ 2{,}5\times\ (65{,}5\text{ Nm})$ |
| Moment zvratu (v $\Delta$) | $M_{\max} / M_N$ | $3{,}1\times\ (81{,}2\text{ Nm})$ |
| Moment setrvačnosti samotného rotoru | $J_{\mathrm{motor}}$ | $0{,}011\text{ kg}\cdot\text{m}^2$ |

---

## 2. Orientace v aplikaci (PC i Meta Quest 3)

### Ovládání na PC
- **3D náhled motoru:** levé tlačítko myši = otáčení pohledu, kolečko = přiblížení, pravé tlačítko = posun. Kliknutím na libovolný konstrukční díl motoru se otevře **informační karta dílu** s jeho materiálem, funkcí a živými veličinami.
- **Horní lišta a lišta pod 3D oknem:** tlačítka **Pozastavit / Spustit**, **Reset**, **Rozložit motor** (nebo plynulý posuvník `0–100 %`), **Zpomalení času** (`0,05×`, `0,20×`, `1,00×`), zobrazení **Pole $B_s$** a **Tok výkonu**, rychlý pohled **Svorkovnice Y/Δ** a **Reset kamery**.
- **Grafy pod 3D oknem:**
  - vlevo **Statická charakteristika** $M_e(n)$ (azurová), $M_{\mathrm{zát}}(n)$ (zelená čárkovaná) a $I_1(n)$ (oranžová) s vyznačeným aktuálním pracovním bodem a třemi oblastmi provozu ($s > 1$, $0 < s \le 1$, $s < 0$);
  - vpravo **Osciloskop (10 s)** s časovými průběhy $n(t)$, $M_e(t)$, $I_1(t)$ a $P_1(t)$.
- **Pravý ovládací panel:** výběr výukového **Scénáře**, elektrické řízení (režim svorek, zdroj AC, zapojení Y/Δ, frekvence $f_1$, $I_{\mathrm{DC}}$, odvod rekuperace, reverzace, odpojení v nule), mechanická zátěž, přídržná brzda, výběr dílu a tabulka **Měřicí přístroje a bilance veličin**.

### Ovládání ve VR (Meta Quest 3)
1. Spusťte aplikaci v prohlížeči Meta Quest Browser a klikněte na **Vstoupit do VR (Quest 3)**.
2. **3D ovládací pult** se zobrazí přímo před vámi: namiřte paprskem ovladače (nebo ruky) na tlačítka (`ZAPNOUT (AC)`, `VYPNOUT`, `Y ↔ Δ`, `Reverzace`, `DC brzda`) a posuvníky (`Frekvence f₁`, `Zátěž M_zát`, `Rozložit motor`, `Zpomalení`) a potvrďte spouští (*Trigger*) nebo špetkou (*Pinch*).
3. **Manipulace s 3D motorem:**
   - **Jednou rukou** (boční tlačítko *Grip* na ovladači Touch Plus nebo sevření palce a ukazováčku – *Pinch* mimo ovládací pult): uchopte motor v prostoru, otáčejte jím a přibližte si svorkovnici, klec rotoru nebo ložiska.
   - **Oběma rukama současně:** roztahováním nebo přibližováním rukou plynule měníte měřítko motoru (`0,25×` až `3,5×`) — ideální pro průzkum rozloženého motoru (*Exploded View*) v nadživotní velikosti.
4. **Organizační tip pro učitele:** Scénář a podrobnější volby (např. typ zátěže nebo odvod rekuperace AFE vs. rezistor) nastavte před vstupem do VR nebo pracujte ve dvojicích: jeden žák zkoumá prostorové děje v Quest 3, druhý sleduje grafy a zapisuje údaje na PC.

---

## 3. Přehled základních vztahů (připomenutí před měřením)

- Synchronní otáčky točivého pole:
  $$n_0 = \frac{60 \cdot f_1}{p}\quad [\text{min}^{-1}]$$
- Skluz motoru (do vzorců vždy dosazujte **bezrozměrně**, tj. např. $2{,}7\,\% = 0{,}027$):
  $$s = \frac{n_0 - n}{n_0}$$
- Frekvence proudů indukovaných v kleci rotoru (AC režim):
  $$f_2 = |s| \cdot f_1\quad [\text{Hz}]$$
- Úhlová rychlost a mechanický výkon na hřídeli:
  $$\omega_m = \frac{2\pi n}{60}\quad [\text{rad/s}], \qquad P_2 = M_2 \cdot \omega_m\quad [\text{W}]$$
- Rotorové Joulovy ztráty v AC režimu:
  $$\Delta P_{\mathrm{Cu2}} = s \cdot P_\delta$$
- Přepnutí zapojení $\Delta \to \mathrm{Y}$ na téže síti $400\text{ V}$:
  $$U_{f,\mathrm{Y}} = \frac{U_{f,\Delta}}{\sqrt{3}}, \qquad I_{1,\mathrm{Y}} = \frac{1}{3}\,I_{1,\Delta}, \qquad M_{e,\mathrm{Y}} = \frac{1}{3}\,M_{e,\Delta}$$
- Závislost momentu zvratu na napětí a frekvenci (přibližný Klossův vztah):
  $$M_{\max} \propto \left(\frac{U}{f_1}\right)^2$$

---

## Úloha 1: Přímý rozběh ze sítě (Δ) vs. rozběh hvězda–trojúhelník (Y → Δ)

### Cíl
Porovnat proudové a momentové poměry při přímém rozběhu motoru v zapojení $\Delta$ a při přepínání $\mathrm{Y} \to \Delta$. Ověřit, proč v zapojení $\mathrm{Y}$ klesá síťový proud i záběrový moment na $1/3$ a proč rozhoduje charakteristika zátěže (ventilátor vs. konstantní zátěž).

### Nastavení v aplikaci
1. **Část A – Přímý rozběh ($\Delta$):** Vyberte scénář **Přímý rozběh ze sítě (Δ)** a stiskněte **Reset**. Pro snazší odečtení špičkových hodnot při $n = 0$ nastavte zpomalení času na **0,20×** (případně **Pozastavit** hned po startu).
2. **Část B – Rozběh $\mathrm{Y} \to \Delta$ s ventilátorem:** Vyberte scénář **Rozběh hvězda–trojúhelník (Y → Δ)** a stiskněte **Reset**. Nechte doběhnout automatické přepnutí (v $t = 1{,}5\text{ s}$ následuje $40\text{ ms}$ stykačová prodleva a sepnutí do $\Delta$).
3. **Část C – Rozběh v $\mathrm{Y}$ proti plné konstantní zátěži:** Ponechte scénář **Rozběh hvězda–trojúhelník (Y → Δ)**, ale v panelu *Mechanická zátěž* změňte **Typ zátěže** na **Konstantní pasivní (třecí brzda)** při $M_{\mathrm{zát}} = 26{,}2\text{ Nm}$. Stiskněte **Reset** a sledujte chování během prvních $1{,}5\text{ s}$ v zapojení $\mathrm{Y}$ (než dojde k přepnutí do $\Delta$; případně v *Ručním laboratorním režimu* nastavte trvale zapojení **Hvězda (Y)** a zapněte AC).

> **Tip pro Quest 3:** Použijte pohled zblízka na otevřenou svorkovnici (na PC tlačítko **Svorkovnice Y/Δ**) a sledujte, jak se při přepnutí `Y ↔ Δ` na VR pultu fyzicky přestaví mosazné můstky na svorkovnici a změní se velikost šipek toku výkonu.

### Co sledovat v grafech a 3D modelu
- **Statická charakteristika:** Porovnejte výšku křivky $M_e(n)$ (záběrový moment $M_z$ v $n = 0$ a moment zvratu $M_{\max}$) a křivky $I_1(n)$ v zapojení $\Delta$ a $\mathrm{Y}$. Sledujte průsečík (nebo absenci průsečíku) modré křivky $M_e(n)$ se zelenou čárkovanou křivkou zátěže $M_{\mathrm{zát}}(n)$.
- **Osciloskop (10 s):** Sledujte počáteční proudovou špičku $I_1(t)$, krátký nulový výpadek proudu během $40\text{ ms}$ prodlevy stykačů a druhý (menší) proudový ráz při přepnutí do $\Delta$.
- **Tabulka telemetrie:** Odečtěte $U$, $U_f$, $I_1$, $I_f$, $M_e$ v okamžiku rozběhu ($n \approx 0$) i v ustáleném běhu.

### Záznam měření

| Režim / okamžik | Zapojení | $U$ [V] | $U_f$ [V] | $I_1$ [A] | $I_f$ [A] | $M_e$ [Nm] | $n$ [min⁻¹] |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Přímý rozběh ($n \approx 0$) | $\Delta$ | | | | | | |
| Rozběh $\mathrm{Y}$ ($n \approx 0$) | $\mathrm{Y}$ | | | | | | |
| Ustálený chod (po přepnutí do $\Delta$) | $\Delta$ | | | | | | |

### Kontrolní otázky pro žáky
1. Vypočítejte z naměřených hodnot poměry $I_{z,\Delta} / I_{z,\mathrm{Y}}$ a $M_{z,\Delta} / M_{z,\mathrm{Y}}$. Vysvětlete pomocí fázového napětí $U_f$ a proudu vinutí $I_f$, proč oba poměry vycházejí přesně **3**.
2. Proč se motor v zapojení $\mathrm{Y}$ bez potíží rozběhl s ventilátorem ($M_{\mathrm{zát}} = 26{,}2\text{ Nm}$), ale proti konstantní třecí brzdě se stejným jmenovitým momentem $26{,}2\text{ Nm}$ se v $\mathrm{Y}$ nerozběhl? Doložte porovnáním hodnot $M_{z,\mathrm{Y}}$ a $M_{\mathrm{zát}}(0)$.
3. Jaký praktický důvod má krátká beznapěťová prodleva ($40\text{ ms}$) mezi rozepnutím hvězdového stykače a sepnutím trojúhelníkového stykače?
4. Lze přepínačem $\mathrm{Y} \to \Delta$ spouštět na síti $400\text{ V}$ motor, který má na štítku napsáno `230 V Δ / 400 V Y`? Své tvrzení zdůvodněte.

---

## Úloha 2: Skluz $s$, frekvence proudů v kleci $f_2$ a sledování skluzové vlny

### Cíl
Pochopit fyzikální podstatu skluzu asynchronního motoru, ověřit vztah $f_2 = |s|\cdot f_1$ při různém zatížení a přímo v rozloženém 3D modelu pozorovat pomalý pohyb proudové (skluzové) vlny v tyčích kotvy nakrátko.

### Nastavení v aplikaci
1. Vyberte scénář **Přímý rozběh ze sítě (Δ)** a nechte motor ustálit.
2. Zapněte **Rozložit motor** (posuvník **Rozložit** nastavte na **80–100 %** — kostra statoru zprůhlední a odkryje magnetický obvod i klec rotoru).
3. Ověřte, že je zaškrtnuta volba **Pole $B_s$**.
4. Nastavte **Zpomalení času** na **0,05×**.
5. Postupně klikněte na konstrukční díl **Klec nakrátko** (otevře se karta se živými hodnotami $s$, $f_2$, $\Delta P_{\mathrm{Cu2}}$, $M_e$).
6. Změňte **Typ zátěže** na **Konstantní pasivní (třecí brzda)** a změřte ustálený stav pro 4 velikosti zátěže: $M_{\mathrm{zát}} = 0\text{ Nm}$ (chod naprázdno), $13\text{ Nm}$ (poloviční zátěž), $26{,}2\text{ Nm}$ (jmenovitá zátěž) a $55\text{ Nm}$ (přetížení). Nakonec vyzkoušejte krátce nastavit zátěž nad moment zvratu (např. $M_{\mathrm{zát}} = 60\text{ Nm}$ po předchozím snížení napětí / přepnutí do $\mathrm{Y}$ nebo během rozběhu při $n = 0$).

> **Tip pro Quest 3:** Roztáhněte rozložený motor oběma rukama na cca `2,0×` velikosti, přisuňte si **klec nakrátko** přímo před oči a na VR pultu nastavte posuvník **Zpomalení** na minimum (`0,02×–0,05×`).

### Co sledovat v grafech a 3D modelu
- **3D model – točivé pole vs. rotor:** Modrá šipka pole $B_s$ a 4 pólové značky (2 červené N, 2 modré S) se otáčejí synchronní rychlostí $n_0$. Porovnejte jejich rychlost s otáčením rotoru $n$ (sledujte mosazné pero na hřídeli).
- **3D model – skluzová vlna v kleci:** Na 28 zkosených hliníkových tyčích klece sledujte barevnou vlnu (oranžová = kladný směr proudu, modrá = záporný směr proudu, šedá = bez proudu):
  - při $M_{\mathrm{zát}} = 0\text{ Nm}$ jsou tyče téměř šedé (minimální proud);
  - se zvyšující se zátěží roste sytost barev i rychlost, jakou vlna „předbíhá“ samotné otáčející se tyče klece.
- **Karta klece a telemetrie:** Sledujte souvislost mezi $n$, $s$, $f_2$, $\Delta P_{\mathrm{Cu2}}$ a účinností $\eta$.

### Záznam měření

| Zatížení $M_{\mathrm{zát}}$ [Nm] | $n_0$ [min⁻¹] | $n$ [min⁻¹] | Skluz $s$ [%] | $f_2$ měřeno [Hz] | $f_2 = |s|\cdot f_1$ výpočet [Hz] | $\Delta P_{\mathrm{Cu2}}$ [W] | $\eta$ [%] |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| $0{,}0$ (naprázdno) | | | | | | | |
| $13{,}0$ | | | | | | | |
| $26{,}2$ (jmenovité) | | | | | | | |
| $55{,}0$ (přetížení) | | | | | | | |

### Kontrolní otázky pro žáky
1. Proč se asynchronní motor v motorickém režimu nikdy nemůže roztočit přesně na synchronní otáčky $n_0 = 1500\text{ min}^{-1}$? Co by se stalo s indukovaným proudem v kleci a s momentem $M_e$, kdyby platilo $n = n_0$?
2. Jak se změní frekvence proudů v kleci $f_2$ od okamžiku rozběhu ($n = 0$) po dosažení jmenovitých otáček ($n \approx 1460\text{ min}^{-1}$)?
3. Zjistěte z měření, proč při velkém skluzu (např. při rozběhu nebo přetížení) prudce rostou tepelné ztráty v rotoru $\Delta P_{\mathrm{Cu2}}$. Pomozte si vztahem $\Delta P_{\mathrm{Cu2}} = s \cdot P_\delta$.
4. Jakou funkci má **zkosení tyčí klece** nakrátko (které jasně vidíte v rozloženém 3D modelu)?

---

## Úloha 3: Skalární řízení otáček frekvenčním měničem $U/f$ (`0–50 Hz`) a oblast odbuzování (`50–80 Hz`)

### Cíl
Ověřit princip skalárního řízení $U/f = \text{konst.}$ pod jmenovitou frekvencí včetně napěťové kompenzace $U_0$ a pochopit pokles magnetického toku i momentu zvratu v oblasti odbuzování nad $50\text{ Hz}$.

### Nastavení v aplikaci
1. Vyberte scénář **Měnič U/f (rozběh 0–50 Hz, řízení do 80 Hz)** a stiskněte **Reset**. Sledujte automatickou rampu $25\text{ Hz/s}$ z $0\text{ Hz}$ na $50\text{ Hz}$.
2. Přepněte **Typ zátěže** na **Konstantní pasivní (třecí brzda)** a nastavte $M_{\mathrm{zát}} = 20{,}0\text{ Nm}$.
3. Klikněte v 3D modelu (nebo v seznamu dílů) na **Statorový svazek plechů s drážkami**, aby se zobrazila živá hodnota **Relativní tok v mezeře $\Phi/\Phi_N$**.
4. Postupně nastavujte posuvníkem **Frekvence statoru $f_1$** hodnoty: $5\text{ Hz}$, $15\text{ Hz}$, $25\text{ Hz}$, $50\text{ Hz}$, $65\text{ Hz}$ a $80\text{ Hz}$. Vždy počkejte na ustálení a zaznamenejte hodnoty.
5. **Zkouška zvratu v odbuzování:** Při $f_1 = 80\text{ Hz}$ zkuste postupně zvyšovat posuvník **Moment zátěže $M_{\mathrm{zát}}$** z $20\text{ Nm}$ směrem ke $40\text{ Nm}$ a pozorujte bod zvratu na statické charakteristice. Poté snižte $M_{\mathrm{zát}}$ zpět na $20\text{ Nm}$.

> **Tip pro Quest 3:** V režimu `Měnič U/f` je na 3D VR pultu odemčený posuvník **Frekvence $f_1$** (`0–80 Hz`). Pozorujte délku azurové šipky pole $B_s$ v rozloženém motoru — mezi $50\text{ Hz}$ a $80\text{ Hz}$ se šipka zkracuje v důsledku poklesu magnetického toku $\Phi$.

### Co sledovat v grafech a 3D modelu
- **Statická charakteristika $M_e(n)$:**
  - V pásmu $5\text{–}50\text{ Hz}$ se celá momentová křivka posouvá vodorovně po ose otáček, zatímco **výška vrcholu $M_{\max}$ zůstává téměř konstantní** ($\approx 80\text{ Nm}$).
  - V pásmu $50\text{–}80\text{ Hz}$ se svislá čárkovaná čára $n_0$ dále posouvá doprava (až k $2400\text{ min}^{-1}$), ale **vrchol $M_{\max}$ prudce klesá**!
- **Osciloskop při rozběhu rampou:** Porovnejte maximální proud $I_1(t)$ při rozběhu měničem $U/f$ oproti přímému rozběhu z Úlohy 1 ($53{,}7\text{ A}$).
- **Tabulka telemetrie + karta statorového svazku:** Sledujte sdružené napětí $U$, poměr $U/f_1$ a relativní tok $\Phi/\Phi_N$.

### Záznam měření ($M_{\mathrm{zát}} = 20{,}0\text{ Nm}$, konstantní zátěž)

| $f_1$ [Hz] | $U$ [V] | Poměr $U/f_1$ [V/Hz] | $n_0$ [min⁻¹] | $n$ [min⁻¹] | $\Phi / \Phi_N$ [%] | $I_1$ [A] | $M_{\max}$ (odhad z grafu) [Nm] |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| $5{,}0$ | | | | | | | |
| $15{,}0$ | | | | | | | |
| $25{,}0$ | | | | | | | |
| $50{,}0$ | | | | | | | |
| $65{,}0$ | | | | | | | |
| $80{,}0$ | | | | | | | |

### Kontrolní otázky pro žáky
1. Proč musí frekvenční měnič při snižování frekvence $f_1$ pod $50\text{ Hz}$ současně snižovat i napětí $U$? Co by se stalo se statorovým proudem a magnetickým obvodem, kdybychom při $10\text{ Hz}$ nechali plných $400\text{ V}$?
2. Jaký význam má napěťová kompenzace $U_0 = 12\text{ V}$ (tzv. *IR boost*) při velmi nízkých frekvencích? Proč je poměr $U/f_1$ při $5\text{ Hz}$ větší než $8{,}0\text{ V/Hz}$?
3. Vysvětlete, proč nad $50\text{ Hz}$ mluvíme o **oblasti odbuzování** (oblasti konstantního výkonu). O kolik procent teoreticky klesne magnetický tok $\Phi$ a o kolik procent klesne moment zvratu $M_{\max}$ při zvýšení frekvence z $50\text{ Hz}$ na $80\text{ Hz}$?
4. Jak se změnil maximální rozběhový proud při rozběhu měničem $U/f$ ve srovnání s přímým rozběhem ze sítě ($\Delta$) z Úlohy 1?

---

## Úloha 4: Tři způsoby elektrického brzdění asynchronního motoru

### Cíl
Porovnat fyzikální princip, průběh brzdného momentu, proudové a tepelné namáhání i tok energií u tří hlavních metod elektrického brzdění: **generátorického (rekuperačního) brzdění**, **brzdění protiproudem** a **brzdění stejnosměrným proudem (DC)**.

### Nastavení v aplikaci
#### Část A – Generátorické / rekuperační brzdění ($s < 0$)
1. **Varianta A1 (spouštění aktivního břemene):** Vyberte scénář **Ruční laboratorní režim**, nastavte **Režim svorek** = `Trojfázové střídavé (AC)`, **Zdroj AC** = `Síť 400 V / 50 Hz`, **Zapojení** = `Trojúhelník (Δ)`, **Typ zátěže** = **Aktivní břemeno (jeřáb / výtah)**, posuvník **Moment zátěže $M_{\mathrm{zát}}$** nastavte na **$-25{,}0\text{ Nm}$** (břemeno táhne motor ve směru otáčení). Zkontrolujte zaškrtnutí volby **Přídržná brzda**.
   - Porovnejte volbu **Odvod energie při rekuperaci**: nejprve **Rekuperace do sítě (AFE)**, potom přepněte na **Brzdný rezistor**.
   - Vyzkoušejte také velmi malé záporné břemeno ($M_{\mathrm{zát}} = -1{,}0\text{ Nm}$) a všimněte si znaménka $P_1$ i stavového odznaku v tabulce.
   - Zkuste odpojit napájení (`Režim svorek = Odpojeno`) se zapnutou a poté krátce s vypnutou přídržnou brzdou.
2. **Varianta A2 (brzdění snížením $f_1$ měničem):** Vyberte scénář **Měnič U/f**, nastavte $J_{\mathrm{zát}} = 0{,}350\text{ kg}\cdot\text{m}^2$ a $M_{\mathrm{zát}} = 5{,}0\text{ Nm}$. Po rozběhu na $50\text{ Hz}$ rychle stáhněte posuvník **Frekvence statoru $f_1$** na **$15\text{ Hz}$**.

#### Část B – Brzdění protiproudem ($s > 1$)
1. Vyberte scénář **Reverzace / brzda protiproudem** a stiskněte **Reset**.
2. V první zkoušce ponechte zaškrtnuté **Odpojit při průchodu nulou** (sledujte okamžik $t = 2{,}0\text{ s}$, kdy se automaticky otočí sled fází, a následné zastavení v $n = 0$).
3. Ve druhé zkoušce **odškrtněte** volbu **Odpojit při průchodu nulou**, stiskněte **Reset** a pozorujte, co se stane po průchodu nulovými otáčkami.

#### Část C – Stejnosměrné DC brzdění (stojící pole $B_s$)
1. Vyberte scénář **Brzdění stejnosměrným proudem**, nastavte **Rozložit motor** na **80 %** (aby bylo vidět pole $B_s$), zpomalení dle potřeby `0,20×`–`1,00×`, a stiskněte **Reset**. V $t = 2{,}0\text{ s}$ se automaticky odpojí AC a přivede se $I_{\mathrm{DC}} = 12\text{ A}$ do svorek U–V.
2. V *Ručním laboratorním režimu* rozběhněte motor v **Δ**, pak přepněte `Režim svorek` na **DC brzdění (svorky U–V)** a sledujte průběh $M_e(n)$ na statické charakteristice až do $n = 0$.
3. **Doplňkový pokus:** Při běžícím DC brzdění ($I_{\mathrm{DC}} = 12\text{ A}$) přepněte zapojení z **Δ** na **Y** a sledujte změnu $U_{\mathrm{DC}}$ a brzdného momentu $M_e$.

### Co sledovat v grafech a 3D modelu
- **Šipky toku výkonu v 3D modelu** (zaškrtnutá volba **Tok výkonu**):
  - **Rekuperace (AFE):** červená šipka mechanického výkonu vstupuje hřídelí do stroje, fialová šipka $P_\delta$ míří z rotoru do statoru, nad svorkovnicí míří **azurová** šipka $P_1$ ven ze stroje ($P_1 < 0$, roste `E_rek`).
  - **Rekuperace (Brzdný rezistor):** směr šipek je stejný, ale výstupní elektrická šipka nad svorkovnicí má **oranžovou** barvu (roste `E_rez`).
  - **Protiproud:** oranžová šipka $P_1$ vstupuje ze sítě dovnitř A SOUČASNĚ červená mechanická šipka vstupuje hřídelí dovnitř — oba výkony se mění v teplo v kleci rotoru!
  - **DC brzdění:** modrá šipka pole **$B_s$ se okamžitě zastaví** (póly N/S stojí v prostoru), zatímco rotor se ještě dotáčí a jeho klec svítí barvami indukovaného brzdného proudu, které u $n = 0$ pohasnou.
- **Statická charakteristika:** Sledujte, ve kterém kvadrantu / barevné oblasti leží pracovní bod u každého typu brzdění.

### Záznam měření (porovnávací tabulka)

| Způsob brzdění | Stav pole $B_s$ | Skluz $s$ | Znaménko $P_1$ | Max. proud $I_1$ / $I_{\mathrm{DC}}$ [A] | Brzdný moment v $n = 0$ [Nm] | Kam jde kinetická energie? |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| Generátorické (AFE) | | | | | | |
| Generátorické (rezistor) | | | | | | |
| Protiproudem | | | | | | |
| Stejnosměrným proudem (DC) | | | | | | |

### Kontrolní otázky pro žáky
1. Jaký je praktický rozdíl mezi měničem s **AFE (aktivním usměrňovačem)** a běžným měničem s **brzdným rezistorem** při rekuperačním brzdění? Proč u slabého záporného břemene těsně nad synchronismem ($1501\text{ min}^{-1}$) zůstává příkon $P_1$ ještě kladný?
2. Proč je **brzdění protiproudem** z hlediska proudového a tepelného namáhání motoru nejnáročnější ze všech tří metod? Proč je nutné odpojit motor při průchodu nulovými otáčkami?
3. Proč při **DC brzdění** nehrozí samovolná reverzace motoru, ale zároveň nelze DC brzděním udržet zavěšené břemeno jeřábu v klidu?
4. *Poznámka k modelu (pro pokročilé):* Proč je při témže svorkovém proudu $I_{\mathrm{DC}} = 12\text{ A}$ brzdný moment v zapojení $\mathrm{Y}$ třikrát větší než v $\Delta$? *(Upozornění učitele: lineární model neobsahuje přesycení železa, takže při velkém $I_{\mathrm{DC}}$ v $\mathrm{Y}$ ukazuje v klidu velmi vysoké $\Phi/\Phi_N$; ve skutečném stroji tok omezí saturace magnetického obvodu a proud je nutné hlídat vůči tepelné únosnosti vinutí.)*

---

## Úloha 5: Konstrukce 12 funkčních celků motoru, svorkovnice `U1–W2` a stroboskopický jev

### Cíl
Poznat konstrukční stavbu trojfázového asynchronního motoru s kotvou nakrátko, umět správně zapojit svorkovnici `U1–V1–W1 / W2–U2–V2` do hvězdy i trojúhelníku a pochopit příčinu a rizika stroboskopického jevu u rotujících strojů.

### Nastavení v aplikaci
1. **Část A – Konstrukce motoru:** Spusťte libovolný scénář v motorickém chodu (např. **Přímý rozběh ze sítě (Δ)**), posuvníkem **Rozložit** rozložte motor na **100 %**. Projděte postupně všechny konstrukční díly klikáním přímo na 3D model (nebo výběrem v rozbalovacím seznamu **Inspekce konstrukčního dílu**).
   > *Poznámka:* Aplikace pokrývá **12 základních funkčních celků** pomocí **13 samostatně vybratelných 3D dílů** (magnetický svazek rotoru a klec nakrátko jsou oddělené, stejně jako přední/zadní ložiskový štít DE/NDE a přední/zadní ložisko).
2. **Část B – Svorkovnice Y / Δ:** Složte motor zpět na `0 %` (nebo nechte mírně rozložený) a stiskněte tlačítko **Svorkovnice Y/Δ** pod 3D oknem. Střídavě přepínejte **Zapojení vinutí** mezi **Hvězda (Y)** a **Trojúhelník (Δ)** a pozorujte rozložení svorek a mosazných můstků.
3. **Část C – Stroboskopický jev:** Nastavte scénář **Přímý rozběh ze sítě (Δ)**, **Zpomalení času** na **1,00×** a sledujte při ustálených otáčkách ($n \approx 1460\text{ min}^{-1}$) čep hřídele s mosazným perem a lopatky chladicího ventilátoru. Poté přepněte zpomalení na **0,20×** a **0,05×** a sledujte varovný žlutý banner nahoře v 3D okně.

> **Tip pro Quest 3:** Tato úloha je ve VR nejefektivnější — rozložte motor na `100 %`, zvětšete si ho oběma rukama a „projděte se“ kolem jednotlivých dílů od krytu ventilátoru (NDE) přes statorový svazek a klec až k hřídeli s perem (DE). Zblízka si prohlédněte mosazné propojky uvnitř svorkovnice.

### Co sledovat v 3D modelu
- **Konstrukční detaily:** podélná chladicí žebra kostry (IC411), 36 drážek statoru z izolovaných dynamoplechů, cívky 3 fází (U, V, W) měnící barvu dle okamžitého proudu, 28 zkosených tyčí klece se zkratovacími kruhy a chladicími lopatkami, kuličky ložisek (rotují poloviční úhlovou rychlostí vůči hřídeli), asymetrické těsné pero na DE čepu hřídele.
- **Svorkovnice:** popisky horní řady `W2 – U2 – V2` a spodní řady `U1 – V1 – W1`; změna polohy 3 mosazných můstků (vodorovné v Y vs. svislé v $\Delta$).
- **Stroboskopický banner:** při `1,00×` se zobrazí varování `⚠ Stroboskopický jev (~60 Hz): skutečně ... min⁻¹ (vpřed) · nastavte zpomalení na 0,05×–0,20×`.

### Záznam inspekce konstrukčních dílů (doplňte vybrané řádky)

| Konstrukční díl | Hlavní materiál | Funkce v motoru | Související živá veličina na kartě |
| --- | --- | --- | --- |
| Kostra statoru | | | |
| Svorkovnice (`U1–W2`) | | | |
| Statorový svazek plechů | | | |
| Statorové vinutí (U, V, W) | | | |
| Rotorový svazek plechů | | | |
| Klec nakrátko | | | |
| Hřídel s perem (DE) | | | |
| Ložiskové štíty (DE / NDE) | | | |
| Valivá ložiska (DE / NDE) | | | |
| Vnější ventilátor a kryt | | | |

### Kontrolní otázky pro žáky
1. Proč jsou magnetické obvody statoru a rotoru složeny z tenkých oboustranně izolovaných **dynamoplechů** ($\sim 0{,}5\text{ mm}$) místo z jednoho kusu plné oceli?
2. Proč je na svorkovnici podle normy ČSN EN IEC 60034-8 horní řada svorek uspořádána v pořadí **`W2 – U2 – V2`** (posunutá oproti spodní řadě `U1 – V1 – W1`), a nikoli `U2 – V2 – W2`? Nakreslete do sešitu schéma propojení můstků pro **Y** a pro **$\Delta$**.
3. Proč se na 60Hz monitoru (při zpomalení `1,00×`) jeví hřídel nebo 10lopatkový ventilátor při $1460\text{ min}^{-1}$ jako stojící, pomalu se točící nebo dokonce otáčející se **opačným směrem**? Vypočítejte frekvenci průchodu lopatek ventilátoru za sekundu.
4. Jaké **bezpečnostní riziko (BOZP)** představuje stroboskopický jev ve skutečné strojírenské dílně nebo elektrotechnické laboratoři a jak se mu v praxi předchází?

---

## 4. Metodické poznámky a časový plán pro učitele

### Doporučený harmonogram
- **45minutová hodina (1 vyučovací hodina):**
  - `0–5 min`: Stručný úvod, seznámení se štítkem motoru a ovládáním.
  - `5–20 min`: **Úloha 1** (rozběh $\Delta$ vs. $\mathrm{Y}\to\Delta$) + společná diskuse.
  - `20–35 min`: **Úloha 2** (skluz, $f_2$, skluzová vlna v *Exploded View*) nebo **Úloha 3** (měnič $U/f$).
  - `35–45 min`: Rychlá ukázka **Úlohy 5** (svorkovnice + stroboskopický jev) a shrnutí.
- **90minutové laboratorní cvičení (2 vyučovací hodiny):**
  - `0–10 min`: Úvod + rozdělení dvojic (případně rotace u 1–2 stanovišť s Meta Quest 3).
  - `10–25 min`: **Úloha 1** (Y/Δ).
  - `25–40 min`: **Úloha 2** (skluz a klec).
  - `40–55 min`: **Úloha 3** ($U/f$ a odbuzování).
  - `55–75 min`: **Úloha 4** (tři způsoby brzdění).
  - `75–90 min`: **Úloha 5** (12 celků, svorkovnice, stroboskop) + kontrola výsledků.

### Rozšíření pro rychlejší žáky
- V Úloze 1 najděte experimentálně v *Ručním režimu* (v zapojení $\mathrm{Y}$) maximální konstantní zátěž $M_{\mathrm{zát}}$, se kterou se motor ještě dokáže rozběhnout (teoretická hranice je těsně pod $M_{z,\mathrm{Y}} = 21{,}8\text{ Nm}$).
- V Úloze 4 porovnejte při stejném počátečním stavu ($1460\text{ min}^{-1}$, $J_{\mathrm{zát}} = 0{,}30\text{ kg}\cdot\text{m}^2$, $M_{\mathrm{zát}} = 0\text{ Nm}$) dobu zastavení a spotřebovanou energii `E_odb` u brzdění protiproudem vs. DC brzdění vs. brzdění měničem $U/f$ s AFE.

---

## 5. Klíč správných odpovědí pro učitele

### Klíč k Úloze 1 (Přímý rozběh Δ vs. Y → Δ)
**Referenční hodnoty ze simulátoru (`siemens-1le1003-4kw`):**
- **Přímý rozběh $\Delta$ ($n = 0$):** $U = 400\text{ V}$, $U_f = 400\text{ V}$, $I_1 = 53{,}72\text{ A}$, $I_f = 31{,}02\text{ A}$, $M_e = 65{,}50\text{ Nm}$.
- **Rozběh $\mathrm{Y}$ ($n = 0$):** $U = 400\text{ V}$, $U_f = 230{,}9\text{ V}$, $I_1 = 17{,}91\text{ A}$, $I_f = 17{,}91\text{ A}$, $M_e = 21{,}83\text{ Nm}$.
- **Ustálený chod v $\Delta$ (při $M_{\mathrm{zát}} = 26{,}2\text{ Nm}$):** $U = 400\text{ V}$, $U_f = 400\text{ V}$, $I_1 \approx 7{,}9\text{ A}$, $I_f \approx 4{,}56\text{ A}$, $M_e \approx 26{,}5\text{ Nm}$ ($M_2 \approx 26{,}1\text{–}26{,}2\text{ Nm}$), $n \approx 1460\text{ min}^{-1}$.

**Odpovědi na kontrolní otázky:**
1. Oba poměry jsou přesně **$3$** ($53{,}72 / 17{,}91 = 3{,}00$; $65{,}50 / 21{,}83 = 3{,}00$). V zapojení $\mathrm{Y}$ je na každé fázi vinutí $U_{f,\mathrm{Y}} = U / \sqrt{3}$ (oproti $U$ v $\Delta$). Proud vinutím tedy klesne $\sqrt{3}$-krát. Protože v $\Delta$ je síťový proud ještě $\sqrt{3}$-krát větší než fázový ($I_{1,\Delta} = \sqrt{3}\,I_{f,\Delta}$), zatímco v $\mathrm{Y}$ je $I_{1,\mathrm{Y}} = I_{f,\mathrm{Y}}$, klesne síťový proud celkem $\sqrt{3}\cdot\sqrt{3} = 3$-krát. Moment je úměrný čtverci napětí na vinutí ($M \propto U_f^2$), tedy klesne na $(1/\sqrt{3})^2 = 1/3$.
2. Záběrový moment v $\mathrm{Y}$ je pouze **$21{,}83\text{ Nm}$**, což je **méně než konstantní zátěž $26{,}2\text{ Nm}$** — motor nepřekoná odpor zátěže z klidu a zůstane stát (v numerickém modelu s hladkou křivkou tření se jen „plazí“ u nuly a hrozí přehřátí). Ventilátor má kvadratickou zátěž $M_{\mathrm{zát}} \propto n^2$, takže při $n = 0$ je $M_{\mathrm{zát}}(0) = 0\text{ Nm} < 21{,}83\text{ Nm}$ — motor se v $\mathrm{Y}$ bez problému rozběhne a teprve ve vyšších otáčkách přepne do $\Delta$.
3. Kdyby sepnul stykač $\Delta$ dříve, než zcela zhasne elektrický oblouk na kontaktech stykače $\mathrm{Y}$, došlo by k **přímému mezifázovému zkratu** napájecí sítě přes kontakty stykačů (uzlový můstek Y proti fázovým přívodům $\Delta$).
4. **Ne!** Motor se štítkem `230 V Δ / 400 V Y` má vinutí dimenzované pouze na fázové napětí $230\text{ V}$. Na síti $400\text{ V}$ smí běžet **výhradně v zapojení $\mathrm{Y}$** — přepnutím do $\Delta$ by vinutí dostalo $400\text{ V}$ ($\sqrt{3}\times$ přepětí), přesytil by se magnetický obvod a vinutí by shořelo. Přepínač $\mathrm{Y} \to \Delta$ na síti $400\text{ V}$ vyžaduje motor `400 V Δ / 690 V Y`.

---

### Klíč k Úloze 2 (Skluz, $f_2$ a skluzová vlna)
**Referenční hodnoty ze simulátoru (400 V $\Delta$, 50 Hz, $n_0 = 1500\text{ min}^{-1}$):**
- $M_{\mathrm{zát}} = 0\text{ Nm}$ (naprázdno): $n \approx 1499{,}5\text{ min}^{-1}$, $s \approx 0{,}03\,\%$, $f_2 \approx 0{,}02\text{ Hz}$, $\Delta P_{\mathrm{Cu2}} \approx 0{,}02\text{ W}$, $\eta$ nedefinováno / velmi malé (čistý výkon zátěži je $0$).
- $M_{\mathrm{zát}} = 13{,}0\text{ Nm}$: $n \approx 1482\text{ min}^{-1}$, $s \approx 1{,}2\,\%$, $f_2 \approx 0{,}6\text{ Hz}$, $\Delta P_{\mathrm{Cu2}} \approx 25\text{ W}$, $\eta \approx 89\,\%$.
- $M_{\mathrm{zát}} = 26{,}2\text{ Nm}$: $n \approx 1460\text{ min}^{-1}$, $s \approx 2{,}67\,\%$, $f_2 \approx 1{,}33\text{ Hz}$, $\Delta P_{\mathrm{Cu2}} \approx 111\text{ W}$, $\eta \approx 88{,}7\,\%$.
- $M_{\mathrm{zát}} = 55{,}0\text{ Nm}$: $n \approx 1390\text{–}1395\text{ min}^{-1}$, $s \approx 7{,}0\text{–}7{,}3\,\%$, $f_2 \approx 3{,}5\text{–}3{,}7\text{ Hz}$, $\Delta P_{\mathrm{Cu2}} \approx 620\text{–}660\text{ W}$, $\eta \approx 82\text{–}83\,\%$.

**Odpovědi na kontrolní otázky:**
1. Kdyby $n = n_0$ ($s = 0$), tyče klece by se otáčely stejně rychle jako točivé pole $B_s$ — neprotínaly by magnetické siločáry, indukované napětí i proud v kleci by klesly na nulu a $M_e = 0\text{ Nm}$. I naprázdno musí motor překonávat vlastní mechanické ztráty ($M_{\mathrm{mech}} > 0$), proto vždy zůstává malý kladný skluz ($n < n_0$).
2. Při rozběhu ($n = 0$, $s = 1$) je $f_2 = f_1 = 50\text{ Hz}$; s rostoucími otáčkami $f_2$ lineárně klesá a při jmenovitých otáčkách ($s \approx 2{,}7\,\%$) dosahuje jen cca **$1{,}33\text{ Hz}$**.
3. Protože platí $\Delta P_{\mathrm{Cu2}} = s \cdot P_\delta$, podíl výkonu přeneseného vzduchovou mezerou, který se v kleci zmaří na teplo, je přímo roven skluzu $s$ (při $s = 1$ se $100\,\%$ výkonu $P_\delta$ mění v teplo v rotoru, při $s = 2{,}7\,\%$ jen $2{,}7\,\%$).
4. **Zkosení tyčí klece** (obvykle o cca 1 statorovou drážkovou rozteč) potlačuje drážkové harmonické magnetického pole — omezuje magnetický hluk (pískání), kolísání momentu při otáčení a parazitní (synchronní/asynchronní) sedla v momentové charakteristice při rozběhu (zabraňuje tzv. „přilepení“ rotoru).

---

### Klíč k Úloze 3 (Měnič $U/f$ a odbuzování)
**Referenční hodnoty ze simulátoru ($M_{\mathrm{zát}} = 20{,}0\text{ Nm}$, $U_0 = 12\text{ V}$):**
- $f_1 = 5\text{ Hz}$: $U = 50{,}8\text{ V}$, $U/f_1 = 10{,}16\text{ V/Hz}$, $n_0 = 150\text{ min}^{-1}$, $n \approx 115\text{–}122\text{ min}^{-1}$, $\Phi/\Phi_N \approx 97\text{–}105\,\%$, $M_{\max} \approx 75\text{–}80\text{ Nm}$.
- $f_1 = 15\text{ Hz}$: $U = 128{,}4\text{ V}$, $U/f_1 = 8{,}56\text{ V/Hz}$, $n_0 = 450\text{ min}^{-1}$, $n \approx 418\text{–}422\text{ min}^{-1}$, $\Phi/\Phi_N \approx 99\,\%$, $M_{\max} \approx 80\text{ Nm}$.
- $f_1 = 25\text{ Hz}$: $U = 206{,}0\text{ V}$, $U/f_1 = 8{,}24\text{ V/Hz}$, $n_0 = 750\text{ min}^{-1}$, $n \approx 720\text{ min}^{-1}$, $\Phi/\Phi_N \approx 98\,\%$, $M_{\max} \approx 81\text{ Nm}$.
- $f_1 = 50\text{ Hz}$: $U = 400{,}0\text{ V}$, $U/f_1 = 8{,}00\text{ V/Hz}$, $n_0 = 1500\text{ min}^{-1}$, $n \approx 1470\text{ min}^{-1}$, $\Phi/\Phi_N \approx 96{,}5\,\%$, $M_{\max} \approx 81{,}2\text{ Nm}$.
- $f_1 = 65\text{ Hz}$: $U = 400{,}0\text{ V}$, $U/f_1 = 6{,}15\text{ V/Hz}$, $n_0 = 1950\text{ min}^{-1}$, $n \approx 1898\text{ min}^{-1}$, $\Phi/\Phi_N \approx 74\,\%$, $M_{\max} \approx 48\text{ Nm}$.
- $f_1 = 80\text{ Hz}$: $U = 400{,}0\text{ V}$, $U/f_1 = 5{,}00\text{ V/Hz}$, $n_0 = 2400\text{ min}^{-1}$, $n \approx 2310\text{–}2320\text{ min}^{-1}$, $\Phi/\Phi_N \approx 60\,\%$, $M_{\max} \approx 32\text{ Nm}$ (při zvýšení $M_{\mathrm{zát}}$ nad $\sim 32\text{ Nm}$ se motor převrhne!).

**Odpovědi na kontrolní otázky:**
1. Magnetický tok je přibližně úměrný podílu $\Phi \propto U / f_1$. Pokud bychom snížili $f_1$ (např. na $10\text{ Hz}$) bez snížení $U$, klesla by reaktance $X_m = 2\pi f_1 L_m$ pětinásobně, magnetický obvod by se extrémně přesytil a statorový proud by mnohonásobně překročil $I_N$ (zničení vinutí).
2. Při nízkých frekvencích klesají reaktance, ale činný odpor statoru $R_1$ zůstává stejný, takže úbytek napětí $R_1 I_1$ „ubere“ velkou část napájecího napětí a tok v mezeře by klesl. Zvýšení napětí o $U_0 = 12\text{ V}$ tento úbytek kompenzuje a udržuje záběrový moment; proto je u $5\text{ Hz}$ poměr $U/f_1 = 50{,}8 / 5 = 10{,}16\text{ V/Hz} > 8{,}0\text{ V/Hz}$.
3. Nad $50\text{ Hz}$ už měnič nemůže zvyšovat napětí nad $400\text{ V}$ (napětí sítě), takže se při dalším růstu $f_1$ snižuje poměr $U/f_1$, tedy slábne magnetický tok (**odbuzování**). Při zvýšení z $50\text{ Hz}$ na $80\text{ Hz}$ klesne tok přibližně na $50/80 = 62{,}5\,\%$ (**pokles o $37{,}5\,\%$**) a moment zvratu na $(50/80)^2 \approx 39\,\%$ (**pokles o cca $61\,\%$**, z $81{,}2\text{ Nm}$ na cca $32\text{ Nm}$).
4. Při rozběhu rampou měniče $U/f$ se motor stále pohybuje v oblasti malého skluzu u pravého okraji charakteristiky, takže rozběhový proud nepřesáhne zhruba **$10\text{–}15\text{ A}$** ($\approx 1{,}3\text{–}2\times I_N$) oproti **$53{,}7\text{ A}$** ($6{,}8\times I_N$) při přímém rozběhu ze sítě.

---

### Klíč k Úloze 4 (Tři způsoby elektrického brzdění)
**Souhrn porovnávací tabulky:**

| Způsob brzdění | Stav pole $B_s$ | Skluz $s$ | Znaménko $P_1$ | Max. proud | Brzdný moment v $n = 0$ | Kam jde kinetická energie? |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| Generátorické (AFE) | točivé ($n > n_0$) | $s < 0$ | $P_1 < 0$ (u většího břemene) | kolem $I_N$ (cca $7\text{–}10\text{ A}$) | $0\text{ Nm}$ (jen pro $n > n_0$) | vrací se zpět do elektrické sítě (`E_rek`) |
| Generátorické (rezistor) | točivé ($n > n_0$) | $s < 0$ | $P_1 < 0$ (export z motoru do DC obvodu) | kolem $I_N$ (cca $7\text{–}10\text{ A}$) | $0\text{ Nm}$ (jen pro $n > n_0$) | maří se v teplo na brzdném rezistoru (`E_rez`) |
| Protiproudem | točivé opačným směrem | $s > 1$ (až $\approx 2$) | $P_1 > 0$ (velký příkon ze sítě!) | velmi vysoký ($\approx 64\text{ A}$) | $M_z \approx 65{,}5\text{ Nm}$ (reverzuje!) | celá v teplo v kleci rotoru (+ ještě energie ze sítě) |
| Stejnosměrným proudem (DC) | **stojící** ($n_0 = 0$) | nedefinováno | $P_1 > 0$ (jen DC ztráty statoru) | nastavený $I_{\mathrm{DC}}$ ($12\text{ A}$) | **$0\text{ Nm}$** | kinetická energie v teplo v kleci rotoru ($\Delta P_{\mathrm{Cu2}}$) |

**Odpovědi na kontrolní otázky:**
1. Měnič s **AFE** má na vstupu řízený polovodičový usměrňovač schopný obousměrného toku energie — brzdnou energii vrací zpět do napájecí sítě (úspora energie u jeřábů, výtahů, odstředivek). Běžný měnič má na vstupu diodový můstek (jednosměrný), takže přebytečná energie by nebezpečně zvýšila napětí DC meziobvodu a musí se zmařit v teplo na externím **brzdném rezistoru**. Při slabém záporném břemenu těsně nad synchronismem ($-1\text{ Nm}$) je generovaný výkon $P_\delta$ menší než vlastní ztráty statoru ($\Delta P_{\mathrm{Fe}} + \Delta P_{\mathrm{Cu1}} \approx 158\text{ W}$), takže rozdíl stále odebírá síť ($P_1 > 0$).
2. Při prohození dvou fází vyskočí skluz na $s \approx 2$ ($197\,\%$). Proud $I_1 \approx 64\text{ A}$ dokonce překračuje záběrový proud ($53{,}7\text{ A}$) a v kleci rotoru se mění v teplo **součet** brzděné kinetické energie i elektrického výkonu $P_\delta$ ze sítě ($\Delta P_{\mathrm{Cu2}} = s \cdot P_\delta$, při $s \approx 2$ jde o desítky kW špičkově!). Pokud motor v $n = 0$ neodpojíme (např. hlídačem nulových otáček), okamžitě se roztočí opačným směrem.
3. Protože pole $B_s$ při DC brzdění stojí, indukuje se napětí v kleci pouze tehdy, když se rotor otáčí ($f_r = p|n|/60$). Jakmile otáčky klesnou na nulu, zmizí indukovaný proud i brzdný moment ($M_e(0) = 0\text{ Nm}$) — motor proto nikdy nereverzuje, ale bez mechanické **přídržné brzdy** by aktivní břemeno jeřábu opět začalo pomalu klesat dolů.
4. V zapojení $\mathrm{Y}$ protéká celý proud $I_{\mathrm{DC}}$ sériově dvěma fázovými vinutími ($[+I_{\mathrm{DC}}, -I_{\mathrm{DC}}, 0]$), zatímco v $\Delta$ se větví v poměru $2/3 : 1/3$ ($[+\frac{2}{3}I_{\mathrm{DC}}, -\frac{1}{3}I_{\mathrm{DC}}, -\frac{1}{3}I_{\mathrm{DC}}]$). Výsledná magnetomotorická síla (MMF) statoru v $\mathrm{Y}$ je $\sqrt{3}$-krát větší než v $\Delta$, a protože brzdný moment je úměrný čtverci MMF (v lineárním modelu), roste přesně **$3\times$** (při $3\times$ vyšším napětí $U_{\mathrm{DC}}$ a $3\times$ vyšších ztrátách $\Delta P_{\mathrm{Cu1}}$).

---

### Klíč k Úloze 5 (Konstrukce 12 celků, svorkovnice `U1–W2` a stroboskopický jev)
**Stručný klíč k tabulce dílů:**
- *Kostra statoru:* AlSi (tlakově litý hliník) — nese svazek a štíty, přenáší reakční moment, žebra odvádějí ztráty $\Delta P_{\mathrm{celk}}$.
- *Svorkovnice:* Al slitina + termoset + mosaz — připojení sítě/měniče a přepínání Y/$\Delta$ ($U$, $U_f$, $I_1$, $I_f$, $\cos\varphi$).
- *Statorový svazek plechů:* izolované křemíkové dynamoplechy $\sim 0{,}5\text{ mm}$ — vedení magnetického toku, potlačení vířivých proudů ($\Delta P_{\mathrm{Fe}}$, $\Phi/\Phi_N$).
- *Statorové vinutí:* smaltovaná měď (Cu), izolace tř. F — vytváří 4pólové točivé pole $n_0$ ($\Delta P_{\mathrm{Cu1}}$, $I_f$, $U_f$).
- *Rotorový svazek + klec nakrátko:* dynamoplechy + tlakově litý hliník `Al 99,5 %` (28 zkosených tyčí + 2 zkratovací kruhy s lopatkami) — indukce proudů frekvence $f_2$, vznik momentu $M_e$ ($s$, $f_2$, $\Delta P_{\mathrm{Cu2}}$).
- *Hřídel s perem:* zušlechtěná ocel `42CrMo4 / C45` — přenos výstupního momentu $M_2$ a výkonu $P_2$.
- *Štíty (DE/NDE) a ložiska (DE/NDE):* Al slitina / ložisková ocel `100Cr6` — souosost vzduchové mezery, přenos sil, mechanické ztráty $\Delta P_{\mathrm{mech}}$.
- *Ventilátor a kryt (IC411):* polyamid `PA66-GF` / ocelový plech — nucené chlazení podél žeber v obou směrech otáčení, ochrana obsluhy před dotykem.

**Odpovědi na kontrolní otázky:**
1. Střídavý magnetický tok v železe indukuje **vířivé proudy**. Rozdělením jádra na tenké vzájemně izolované křemíkové plechy ($\sim 0{,}5\text{ mm}$) se přeruší jejich dráhy, výrazně se zvýší elektrický odpor pro vířivé proudy a dramaticky klesnou ztráty v železe $\Delta P_{\mathrm{Fe}}$ a přehřívání jádra.
2. Posunutím horní řady na `W2 – U2 – V2` leží pod koncem každé fáze začátek následující fáze (`U1` pod `W2`, `V1` pod `U2`, `W1` pod `V2`). Díky tomu lze zapojit **trojúhelník ($\Delta$)** pouhými **třemi svislými přímými můstky** bez křížení vodičů (`U1–W2`, `V1–U2`, `W1–V2`) a **hvězdu (Y)** spojením horní řady **vodorovnými můstky** (`W2–U2–V2`).
3. Při $n = 1460\text{ min}^{-1}$ se hřídel otočí $f_{\mathrm{ot}} = 1460 / 60 = 24{,}33\times$ za sekundu a 10lopatkový ventilátor má frekvenci průchodu lopatek **$f_{\mathrm{lop}} = 10 \times 24{,}33 = 243{,}3\text{ Hz}$**. Snímková frekvence běžného monitoru ($60\text{ Hz}$, Nyquistova mez $30\text{ Hz}$) tuto rychlost nestíhá jednoznačně vzorkovat (dochází k *aliasingu*): mezi dvěma snímky se ventilátor pootočí o něco více než $4$ rozteče lopatek (nebo o málo méně než celočíselný násobek při jiných otáčkách), takže oko vnímá zdánlivě pomalý pohyb vpřed, stání nebo i pohyb **pozpátku**. Po zpomalení na `0,05×` klesne vizuální frekvence $20\times$ pod Nyquistovu mez a pohyb je zobrazen věrně.
4. **BOZP:** Pod pulzujícím osvětlením (starší zářivky s tlumivkou nebo levné LED bez vyhlazení blikající na $100\text{ Hz}$) se může rychle rotující vřeteno soustruhu, vrtačky nebo hřídel motoru při otáčkách blízkých násobkům síťové frekvence (např. $1500$ nebo $3000\text{ min}^{-1}$) **jevit jako zcela stojící**! Obsluha se může pokusit na hřídel sáhnout a utrpět těžký úraz. Prevencí je použití elektronických předřadníků (vysokofrekvenční napájení svítidel), bezblikového (*flicker-free*) LED osvětlení nebo zapojení sousedních svítidel na různé fáze (L1, L2, L3) trojfázové sítě.

---
*Autor: Filip Hanel (2026) · Licence textu: CC BY-SA 4.0 · Vytvořeno s asistencí AI nástrojů a ověřeno nezávislým fyzikálním přepočtem.*
