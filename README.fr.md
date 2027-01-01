# Ravebench

<p align="center"><a href="https://guillaumemonet.github.io/ravebench/"><img src="img/banner-fr.png" alt="Ravebench, un studio de musique complet dans votre navigateur. Jouez-y en ligne sur guillaumemonet.github.io/ravebench. Se joue avec l'Akai APC Key 25 mk1 et mk2, le Numark Party Mix, tout clavier MIDI, ou la souris et le clavier" width="100%"></a></p>

**L’établi du son : un studio de musique complet dans le navigateur, pour le studio et la scène, né dans le hardcore et ouvert à tous les styles.**

*Par Guillaume Monet* · [English version](README.md) · <sub>[☕ Soutenir le projet](https://paypal.me/holythunderblade)</sub>

> **▶ Jouez-y en ligne, tout de suite : [guillaumemonet.github.io/ravebench](https://guillaumemonet.github.io/ravebench/)**. Gratuit et open source, rien à installer : ouvrez le lien dans Chrome, Edge ou Firefox et cliquez sur **Démarrer**.

## Matériel

Ravebench n'est pas lié à un contrôleur. Il se joue à la **souris et au clavier de l'ordinateur**, avec **n'importe quel clavier MIDI** (synthé, réglages par MIDI learn), et reconnaît ces contrôleurs dès qu'ils sont branchés, LEDs comprises :

| Contrôleur | Ce qu'il pilote | État |
|---|---|---|
| **Akai APC Key 25 mk1** | pads, lanceur de clips, potentiomètres, clavier, effets de performance | ✅ pris en charge, essayé sur l'appareil |
| **Akai APC Key 25 mk2** | la même chose, avec les pads RVB | ✅ pris en charge (d'après le protocole MIDI d'Akai) |
| **Numark Party Mix** | les platines : jog wheels, lecture / cue / sync, pads, égaliseur, filtre, crossfader, casque | ✅ pris en charge, essayé sur l'appareil |

<p align="center"><a href="https://github.com/guillaumemonet/ravebench/issues"><img src="img/hardware-fr.png" alt="Appel au matériel : aidez Ravebench à jouer avec votre matériel. Prêtez ou envoyez un contrôleur, ouvrez une issue" width="100%"></a></p>

> **Appel au matériel** 🙏 Ravebench est gratuit et développé sur les deux seuls contrôleurs que je possède. Si vous fabriquez, vendez ou possédez simplement des **contrôleurs à pads, contrôleurs DJ, claviers MIDI ou grooveboxes** et aimeriez qu'ils fonctionnent avec Ravebench, je serais vraiment ravi de les ajouter, et de partager librement le résultat avec toutes celles et ceux qui en jouent. Si vous aviez la gentillesse de prêter ou d'envoyer un appareil, n'hésitez surtout pas à me contacter en [ouvrant une issue](https://github.com/guillaumemonet/ravebench/issues). Merci infiniment !

## Ce qu'il y a dedans

Ravebench s'organise autour d'une **timeline** : on glisse des sons d'une bibliothèque rangée par catégorie sur des pistes, les blocs se calent à la mesure et tout joue au même tempo. Les autres outils (pads du sampler, TR-909, synthé, table de mixage, effets…) sont des **plugins** qui s'ouvrent dans des fenêtres, et on les joue en direct à la souris, au clavier de l'ordinateur, avec un clavier MIDI ou l'un des [contrôleurs pris en charge](#matériel). Rien à installer à part un navigateur :

- **Timeline** : 16 pistes au départ (jusqu'à 64), chacune avec ses potentiomètres (volume, pano, filtres, envois) ; glisser, allonger (les boucles se répètent), copier et déplacer des blocs ; jouez les pads ou le clavier pendant l'enregistrement et chaque coup devient un bloc, en direct, et les notes du synthé un bloc de notes ; retouchez les notes dans un **piano roll** ; changez de tempo en cours de morceau avec des **points de tempo** (sauts ou rampes, de 40 à 400 BPM) ; hachez une piste en tranches **glitch** (rejouées, à l'envers, une octave plus haut ou plus bas, sautées, d'après une graine) ; la TR-909 s'enregistre en audio ; sélectionnez plusieurs blocs et copiez / collez-les.
- **Geler une piste / rendre en audio** : une piste lourde est rendue une fois puis jouée en audio (lecture plus légère), son volume, son pano, ses envois et son bus restant réglables ; ou elle devient un bloc audio sur une nouvelle piste.
- **Bibliothèque de sons** : 989 sons rangés en arbre **famille › type** (Drums › Kicks, Snares, Claps…, Bass, Leads, Keys, Pads & Strings, Vocals, FX, Guitars), avec des filtres coups / boucles et une recherche par nom, note ou style, à commencer par les nouvelles banques **Anthem** (200 sons faits pour construire un hymne hardcore) les banques **Anthem hooks** et **Lead riffs** et les sons **Basslines** et **Hardcore supersaw** (102 mélodies, riffs de lead, lignes de basse et déclinaisons de supersaw de 2 ou 4 mesures, du hardcore à la trance, l'acid, la hardstyle, la techno, la house, la drum'n'bass, le dubstep et la trap) la banque **War drums** (taikos, timbales, caisse claire de marche, cymbales, impacts, chacun en 3 forces et 2 variantes) et la banque **Early hardcore** (40 sons dans le style des soirées de Rotterdam du milieu des années 90 : kicks 909 distordus à longue queue qui gronde, claps énormes réverbérés, hoovers, stabs mentasm, sirènes, beats de 170 à 200 BPM) et la banque **Forge** (métal synthétisé : enclumes, tôles, porte de fer, rail, chaîne, cloche d'église et glas qui jouent juste en notes), plus vos propres sons, vos enregistrements et vos **motifs** (un motif de TR-909, de TR-808 ou de TB-303, une grille du séquenceur ou un bloc de notes, enregistrés avec leur instrument et retrouvés dans tous vos projets) ; un clic pour écouter, glisser pour poser.
  - neuf **banques hardcore / gabber / hardstyle synthétisées** (sans doublons), dont deux banques de **80 mélodies** : kicks Rotterdam et terror distordus, hoovers, stabs rave, screeches, basses hardcore, cordes dramatiques, pianos rave oldschool, breakbeats, kicks et leads mainstream sombres, kicks uptempo modernes à queue brute, supersaws, cris, effets et boucles à 190 BPM ;
  - cinq banques d'échantillons **libres de droits (CC0)**.
- **Plugins** dans des fenêtres déplaçables et aimantées :
  - **Sampler 40 pads** avec 25 banques (les sons d'une banque se chargent quand vous l'affichez : démarrage rapide), des LEDs synchronisées avec l'écran, et le glisser-déposer de vos propres sons ;
  - **Émulation TR-909** : les 11 instruments synthétisés en direct, **distorsion par instrument (drive + 5 formes)**, séquenceur 16 pas et 8 patterns ; les motifs de la TR-909 et de la TR-808 vont sur la timeline en blocs de batterie qu'on rouvre dans leur fenêtre, et les blocs de notes ou fichiers MIDI se changent en motifs de batterie (carte General MIDI) ;
  - **Émulation TR-808** : ses 13 instruments (grosse caisse à longue tenue, cloche, claves, maracas…), avec le même séquenceur, les mêmes kits et la même distorsion que la 909 ;
  - **Séquenceur pas à pas** : n'importe quel son de pad sur 16 à 64 pas, 8 patterns, posé sur la timeline en bloc séquenceur qu'on rouvre dans le séquenceur (ou en blocs de pads), ou enregistré en jouant ;
  - **Découpeur de breaks** : un break coupé sur ses coups (ou en parts égales), un pad par tranche et le motif d'origine dans le séquenceur pas à pas, pour le jouer à n'importe quel tempo sans changer de hauteur ;
  - **Piano roll** : éditez les notes des blocs du synthé (hauteur, durée, vélocité, copier / coller, quantification, saisie pas à pas au clavier de l'APC) ;
  - **Designer de kick** : fabriquez votre propre kick distordu avec 12 potentiomètres et 12 presets, ou en mode expert couche par couche (clic, corps, queue avec deboom et saturation en deux bandes), accordez sa queue sur la tonalité du morceau, faites-lui jouer une mélodie de kick dans le piano roll, puis envoyez-le sur un pad ou dans la bibliothèque ;
  - **Designer d'effet** : dessinez la courbe d'un effet (volume, filtres, panoramique, saturation, envois) sur 1, 2 ou 4 temps et posez-la sur n'importe quelle piste ;
  - **Générateur** : accords, mélodie et ligne de basse d'hymne (contretemps, roulante, reverse bass de la hardstyle, acid…) à partir d'une suite d'accords, avec des suggestions qui apprennent votre goût ;
  - **Breizh generator** : des airs à la manière des sonneurs bretons (an dro, gavotte, marche, gwerz) joués par la bombarde, le biniou, la cornemuse, un couple de sonneurs ou un bagad, avec notes d'agrément, bourdons et percussions de bagad (caisse claire seule ou pupitre, ténors, grosse caisse : frisés, flas, roulements ; banque **Bagad**, synthétisée) ;
  - **Correction de justesse** : la voix d'une prise recalée sur une tonalité (celle du Générateur) ou sur la mélodie d'un lead, de l'effet robotique à la correction naturelle (vitesse, humanisation, formants, mélange), consonnes et souffles intacts ;
  - **Designer de montée** : la montée avant un drop en un clic : riser de bruit, uplifter, roulement de caisse claire et charleys qui se resserrent, cymbale à l'envers sur le drop, roulement de kick, sub drop et impact, filtre qui monte et silence avant le drop ;
  - **Générateur de voix** : tapez un texte, une voix neuronale le chante, le scande, le chuchote ou le dit en robot sur les notes d'un lead ou d'une nappe (scandé et chuchoté peuvent aussi suivre un débit naturel), avec plusieurs voix (françaises et anglaises), chœur et harmonie, une **foule** jusqu'à 60 personnes (de l'homme au lutin, écarts dans le temps et l'espace, distance, saturation) et une prise qui tient en n temps ;
  - **Textures organiques** : bulles de boue, eau remuée, gouttes, souffle monstrueux, bois qui grince, cris d'animaux lointains et insectes synthétisés, et des textures d'horreur (os, terre sur un cercueil, pierre qui racle, chaînes, vent, tonnerre lointain, gorge) et des petites créatures (ricanements, foule de petits pas sur le tempo), le ressac sur une côte de galets et le vent dans le feuillage, tirés d'une graine, posés en bloc audio ;
  - **Nuage de grains** : un pad, une prise ou un bloc rendu changé en nuage de grains (taille, densité, position et dérive, hauteur et dispersion, sens, largeur, graine), posé en bloc audio qui garde ses réglages et se modifie ;
  - **Platines** : disposées comme un contrôleur DJ, deux decks avec disques à scratcher (en avant et en arrière), sync, cue, 4 pads par deck (hot cue, boucle, sampler, effets), au milieu une bibliothèque de musiques tirée d'un dossier de l'ordinateur, égaliseur, filtre DJ et crossfader ;
  - **Basse acid façon TB-303** : séquenceur de 1 à 64 pas avec accent et slide, filtre résonant à enveloppe, distorsion, saisie au clavier de l'APC, calée sur la 909 ; ses motifs vont sur la timeline en blocs 303 qu'on rouvre dans la 303, avec automation du filtre et du drive, et les blocs de notes ou fichiers MIDI se changent en motifs de 303 ;
  - **Synthé à oscillateurs** : 3 oscillateurs avec unisson, FM, modulation en anneau, bruit, filtre 12 / 24 dB, 2 enveloppes, LFO calé sur le tempo, poly / mono / legato, 15 presets et les vôtres ;
  - **Synthé en couches** au clavier : 56 presets en 13 familles (cordes, nappes, chœurs, supersaw, hoovers, leads, basses, stabs, claviers, Breizh, guitares, cuivres, effets) avec ensemble, largeur stéréo, vibrato et 8 potentiomètres d'expression, mode accords et arpégiateur calé sur le tempo ;
  - **Table de mixage** : une voie par outil avec panoramique, envois delay et reverb, muet / solo, vumètres, jusqu'à 4 effets d'insert (dont un **égaliseur paramétrique** avec le spectre derrière sa courbe, une **baisse par une autre piste**, sur tout le son ou une bande, une **distorsion multibande** avec une forme par bande, une **réverbe coupée net** après une durée ou une fraction de temps, une **réverbe shimmer** à **lieux** (salle, dolmen, grotte, nef, plaque, ou votre propre réponse impulsionnelle), un **façonneur de transitoires**, un **filtre en peigne** qui peut suivre les notes, un **notch mobile**, un **filtre à formants**, un **écho court** en millisecondes et la **distorsion parallèle**), un **sidechain** déclenché par les kicks et dosé piste par piste, une vue **Masquage** (quelles pistes se disputent les mêmes fréquences sur un passage), des retours delay et reverb qui s'effacent pendant le jeu, **8 bus** pour traiter des pistes ensemble, et une **chaîne master** (graves en mono et largeur stéréo, compresseur, compression multibande façon OTT, écrêteur, limiteur, sonie en LUFS, corrélation de phase) ; chaque piste de la timeline a aussi son solo et ses effets d'insert ;
  - **Câblage** : reliez librement les outils et des **boîtes à effets** (distorsion, PCF, filtre, delay, reverb, compresseur, bitcrusher), tout calé sur le tempo ;
  - **Visualiseur** dans l'esprit Winamp : 21 modes (spectre à LED, oscilloscope, tourbillons Milk, vumètres hi-fi, texte qui cogne, particules, barres Amiga, spectrogramme, et modes 3D / GPU : tunnel, paysage synthwave, blob, hyperespace, fractale, lasers, ville de spectre, mur de LED, metaballs, plasma, rotozoomer, fluide, réaction-diffusion), filtres empilables (CRT, kaléidoscope, glitch, stroboscope), et une fenêtre projecteur pour un deuxième écran ;
  - **Effets de performance** (rolls, balayages de filtre, tape-stop, pump), **égaliseur général**, **scènes** rappelées à la mesure suivante, **lanceur de clips** (aussi sur les 40 pads de l'APC), **horloge MIDI**, **MIDI learn** pour tout autre clavier ou contrôleur MIDI, avec un moniteur MIDI.
- **Production et Live** : deux espaces de travail sur le même projet, chacun avec ses fenêtres et sa disposition (Production gris sombre à accents orange, Live bleu nuit à accents magenta) ; changer de mode n'arrête pas le son.
- **Nouveau morceau** : choisissez un style (early hardcore, gabber, anthem, frenchcore, uptempo, industrial, terror, happy hardcore, rave, hardstyle, breizhcore, hardcore sombre) et un plan de morceau, et le morceau est posé en quelques secondes : tempo, kick, batterie, basse, accords, lead, montées avant les drops et repères.
- **Enregistrer et ouvrir** tout le projet, le morceau ou les réglages de chaque outil (fichiers `.ravebench`), **export WAV rapide et stems**, **enregistrement WAV** de votre session et **export / import de kits** ; import des **fichiers MIDI** et des **modules de tracker** (.mod, .xm : samples sur les pads, une piste par voie et un bloc par pattern).
- Interface en **français ou en anglais**, selon la langue du navigateur.

> 🚧 **Ravebench est en constante évolution.** De nouvelles fonctions arrivent régulièrement, et plein d'autres sont en route. Mettez une étoile ou suivez le dépôt pour voir ce qui arrive (voir la [feuille de route](#feuille-de-route)) !

---

## Captures d'écran

![Ravebench : bibliothèque de sons, timeline avec le morceau de démo, et la fenêtre des pads](docs/screenshots/overview-fr.png)

| | |
|---|---|
| **Pads du sampler et éditeur de pad**<br>[![Les 40 pads de la banque Anthem drums et l'éditeur de pad](docs/screenshots/pads-fr.png)](docs/screenshots/pads-fr.png) | **Synthé**<br>[![Fenêtre Synthé : familles, presets, potentiomètres d'expression, accords et arpégiateur](docs/screenshots/synth-fr.png)](docs/screenshots/synth-fr.png) |
| **TR-909**<br>[![Fenêtre TR-909 : séquenceur 16 pas, et les potentiomètres avec la distorsion par instrument](docs/screenshots/tr-fr.png)](docs/screenshots/tr-fr.png) | **TB-303**<br>[![Fenêtre TB-303 : grille avec octaves, accents et slides, et ses potentiomètres](docs/screenshots/acid-fr.png)](docs/screenshots/acid-fr.png) |
| **Designer de kick**<br>[![Designer de kick : presets, 12 potentiomètres et la forme d'onde](docs/screenshots/kick-fr.png)](docs/screenshots/kick-fr.png) | **Platines**<br>[![Platines : un deck de chaque côté, la bibliothèque de musiques et la table de mixage au milieu](docs/screenshots/decks-fr.png)](docs/screenshots/decks-fr.png) |
| **Table de mixage et chaîne master**<br>[![Table de mixage : voies, effets d'insert, sidechain et chaîne master avec la sonie en LUFS](docs/screenshots/mixer-fr.png)](docs/screenshots/mixer-fr.png) | **Câblage**<br>[![Fenêtre Câblage : les outils à gauche, les boîtes à effets au milieu, le master à droite](docs/screenshots/patch-fr.png)](docs/screenshots/patch-fr.png) |
| **Effets de piste**<br>[![Timeline de la démo 2 avec une ligne d'effets sous chaque piste et l'onglet Effets de la bibliothèque](docs/screenshots/tlfx-fr.png)](docs/screenshots/tlfx-fr.png) | **Scènes et performance**<br>[![Fenêtre Scènes avec des scènes enregistrées, et les effets de performance](docs/screenshots/scenes-fr.png)](docs/screenshots/scenes-fr.png) |
| **Piano roll**<br>[![Piano roll : le hook de hoover de la démo 2, avec la bande des vélocités](docs/screenshots/roll-fr.png)](docs/screenshots/roll-fr.png) | **Synthé à oscillateurs**<br>[![Synthé à oscillateurs : trois oscillateurs, filtre, enveloppes, LFO et presets](docs/screenshots/osc-fr.png)](docs/screenshots/osc-fr.png) |
| **Visualiseur : fractale + kaléidoscope + glitch**<br>[![Visualiseur, Fractale 3D avec les filtres kaléidoscope et glitch empilés](docs/screenshots/viz-fr.png)](docs/screenshots/viz-fr.png) | **Visualiseur : Paysage 3D**<br>[![Visualiseur, Paysage 3D : grille synthwave façonnée par le spectre](docs/screenshots/viz3d-fr.png)](docs/screenshots/viz3d-fr.png) |
| **Générateur : accords et mélodie**<br>[![Fenêtre Générateur, onglet Mélodie : réglages de la mélodie et son brouillon dans le piano roll](docs/screenshots/gen-fr.png)](docs/screenshots/gen-fr.png) | **Designer d'effet**<br>[![Designer d'effet : une courbe de volume dessinée sur un temps](docs/screenshots/curve-fr.png)](docs/screenshots/curve-fr.png) |
| **Séquenceur pas à pas**<br>[![Séquenceur pas à pas : une ligne par son de pad, 16 pas, patterns et longueur](docs/screenshots/seq-fr.png)](docs/screenshots/seq-fr.png) | **Découpeur de breaks**<br>[![Découpeur de breaks : un break découpé sur ses coups, tranches numérotées](docs/screenshots/slicer-fr.png)](docs/screenshots/slicer-fr.png) |

## Démarrage rapide

**En ligne** : ouvrez **[https://guillaumemonet.github.io/ravebench/](https://guillaumemonet.github.io/ravebench/)** dans Chrome, Edge ou Firefox, cliquez sur **Démarrer** et autorisez les appareils MIDI. Rien à installer ; le site suit la dernière version du projet.

Vos projets, sons importés et réglages restent dans votre navigateur, séparément pour chaque adresse : ce que vous avez fait dans la version locale n'est pas dans la version en ligne (et inversement). Pour passer un projet de l'une à l'autre, enregistrez-le (**Enregistrer** dans l'en-tête) et ouvrez le fichier dans l'autre.

**En local** (marche sans Internet) :

1. Téléchargez le projet : `git clone https://github.com/guillaumemonet/ravebench.git`, ou le ZIP depuis GitHub.
2. Lancez `start.bat` (Windows) ou `./start.sh` (macOS / Linux), puis ouvrez http://localhost:8025 dans Chrome, Edge ou Firefox.
3. Cliquez sur **Démarrer** et autorisez les appareils MIDI. Un contrôleur est facultatif : tout fonctionne aussi à la souris et au clavier de l'ordinateur.

Il faut seulement Python 3, pour le petit serveur local. Détails : [Premiers pas](docs/manuel/demarrage.md).

## Manuel

Le mode d'emploi complet est dans [docs/manuel](docs/manuel/README.md) ; chaque fenêtre de l'application a aussi son aide (bouton **?**).

1. **[Premiers pas](docs/manuel/demarrage.md)** : Prérequis, Installation, Lancement, Production et Live, Nouveau morceau, Langue, Compatibilité matérielle
2. **[Le contrôleur APC Key 25](docs/manuel/apc.md)** : Commandes sur l'APC, Potentiomètres, Effets de performance, Autres claviers MIDI et MIDI learn
3. **[Pads et banques](docs/manuel/pads.md)** : Banques, Tempo et boucles, Découpeur de breaks
4. **[Timeline, bibliothèque et piano roll](docs/manuel/timeline.md)** : Timeline et bibliothèque de sons, Fiche d'un son, Modifier un son fait par un outil, Motifs dans la bibliothèque, Automation, Points de tempo, Marqueurs, Effets de piste, Geler une piste, Piano roll, Démo
5. **[Instruments](docs/manuel/instruments.md)** : TR-909, TR-808, Séquenceur pas à pas, TB-303, Synthé, Synthé à oscillateurs, Designer de kick
6. **[Générateur : accords, mélodie et basse](docs/manuel/generateur.md)**
7. **[Mixage et effets](docs/manuel/mixage.md)** : Designer d'effet, Table de mixage, Bus, Chaîne master et sonie, Câblage
8. **[Live : platines, scènes, visualiseur](docs/manuel/live.md)** : Platines, Lanceur de clips, Scènes, Visualiseur, Fenêtres des plugins
9. **[Fichiers et enregistrement](docs/manuel/fichiers.md)** : Enregistrer et ouvrir, Enregistrement et kits, Fichiers MIDI, Modules de tracker, Entrée audio (micro, carte son)
10. **[Dépannage](docs/manuel/depannage.md)** : Dépannage, Régénérer les banques de sons (facultatif)

## Feuille de route

Objectif : faire de Ravebench un outil professionnel, au studio comme en live, étape par étape.

1. **Fondations** : tests automatiques, code découpé en modules, sons chargés à la demande, manuel complet. *(fait)*
2. **Mixage pro** : effets d'insert sur chaque piste, bus, chaîne de master (compresseur, limiteur, vumètre en LUFS), solo. *(fait)*
3. **Édition** : couper un bloc, fondus, gain, inversion, transposition, menu contextuel, marqueurs, annuler / rétablir partout. *(fait)*
4. **Automation** : des courbes de réglages dessinées sur la timeline, pour les réglages des pistes, ceux des effets d'insert et le volume des bus. *(fait)*
5. **Live** : lanceur de clips, MIDI learn pour d'autres contrôleurs, horloge MIDI. *(fait)*
6. **Tonalité et étirement** : étirement temporel qui garde la hauteur et transposition des sons de la timeline et du lanceur. *(fait ; les boucles des pads suivront)*
7. **Entrées** : enregistrement audio (micro, carte son), fichiers MIDI et modules de tracker (.mod, .xm). *(fait)*

Idées gardées pour plus tard : un **sampler de voix et vocoder**, **plusieurs exemplaires** de la TB-303 et de la TR-909, et un **générateur de boucles par IA** (un modèle de musique open source qui tourne sur votre machine).

Les idées et suggestions sont les bienvenues dans les [issues](https://github.com/guillaumemonet/ravebench/issues).

## Compatibilité matérielle

Voir [Matériel](#matériel) en haut de page : l'Akai APC Key 25 mk1 et mk2 et le Numark Party Mix sont reconnus dès qu'ils sont branchés, tout autre clavier ou contrôleur MIDI fonctionne par MIDI learn, et tout marche aussi à la souris et au clavier de l'ordinateur. Détails : [Le contrôleur APC Key 25](docs/manuel/apc.md) et [Platines](docs/manuel/live.md).

## Pour les développeurs

Ravebench est une page web sans étape de compilation ni dépendance : des moteurs audio (`js/*.js`) et l'application, un module par domaine (`js/app/`). Organisation du code, conventions et structure du projet : [docs/dev](docs/dev/README.md).

`npm test` vérifie le code (syntaxe, traductions, pages d'aide, fichiers de sons), puis lance environ 125 tests dans Firefox (sans fenêtre), chacun sur un domaine de l'application : pads, instruments, timeline, effets, fichiers, platines, visualiseur, bibliothèque. Ils tournent aussi sur GitHub à chaque envoi, en quatre groupes sur quatre machines en même temps ; quand ils passent sur `main`, le même workflow (`.github/workflows/tests.yml`) publie le site sur GitHub Pages ([version en ligne](https://guillaumemonet.github.io/ravebench/)). Il faut Node.js 18 ou plus et Firefox, rien à installer. Détails et écriture d'un test : [docs/dev/tests.md](docs/dev/tests.md).

## Crédits

- Conception et développement : **Guillaume Monet**
- Banques 2 à 6 : échantillons de [Sonic Pi](https://github.com/sonic-pi-net/sonic-pi), domaine public (CC0). Voir `sounds/CREDITS.md`.
- Banques gabber et kit de départ : synthétisés par le code de Ravebench.
- Protocole MIDI de l'APC Key 25 mk2 : documentation Akai Professional.

## Licence

Code publié sous [licence MIT](LICENSE) © 2026 Guillaume Monet. Les échantillons Sonic Pi des banques 2 à 6 restent dans le domaine public (CC0).

Akai Professional, APC, Numark et Party Mix sont des marques d'inMusic Brands, Inc. Roland, TR-909 et TB-303 sont des marques de Roland Corporation. Ravebench est un projet indépendant, sans lien avec ces sociétés ni soutien de leur part.
