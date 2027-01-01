# Live : platines, scènes, visualiseur

← [Mixage et effets](mixage.md) · [Sommaire](README.md) · [Fichiers et enregistrement](fichiers.md) →

Les outils pour jouer en public : platines, scènes, visualiseur et fenêtres des plugins.

## Platines

[![Platines : un deck de chaque côté avec son disque, son pitch, ses pads et leurs modes ; au milieu la bibliothèque de musiques, la table de mixage et le crossfader](../screenshots/decks-fr.png)](../screenshots/decks-fr.png)

Deux decks pour mixer et scratcher vos morceaux et n'importe quel son : boucles de la bibliothèque, vos enregistrements, vos fichiers audio. La fenêtre est disposée comme un contrôleur DJ : un deck de chaque côté (forme d'onde, disque, pitch, transport, 4 pads), et au milieu la bibliothèque de musiques, la table de mixage et le crossfader.

- **Charger** : dans la **bibliothèque de musiques** (au milieu), choisissez un morceau puis **◀ Charger A** ou **Charger B ▶**, double-cliquez dessus (il va sur le deck qui ne joue pas) ou glissez-le sur un deck. Vous pouvez aussi glisser un son de la bibliothèque de sons, ou un fichier audio, sur un deck (ou clic droit sur un son › **Charger dans…** › **Platine A / B**).
- **▶ / ❚❚** lecture / pause. **Cue** : en lecture, retour au point de cue et pause ; à l'arrêt, place le point de cue. Clic sur la forme d'onde pour s'y rendre. **Boucle** (en haut du deck) joue tout le son en boucle ; un morceau de la bibliothèque de musiques ne boucle pas : il s'arrête à la fin.
- **Sync** : le deck suit le tempo global (quand le tempo du son est connu : boucles de la bibliothèque, ou deviné d'après la durée pour les autres fichiers), continue de le suivre quand vous changez le tempo, et démarre à la mesure suivante. Sans Sync, le **Pitch** (curseur vertical à côté du disque) change la vitesse de ±8 % ; double-clic pour revenir à 0.
- **Scratch** : tenez le disque à la souris et bougez-le, en avant ou en arrière ; relâchez-le pour qu'il reparte. Comme sur une vraie platine, le disque suit la **position** de la main (pas sa vitesse), avec un peu d'inertie qui gomme les à-coups de la souris ; relâché, il garde l'élan de la main et le moteur le ramène à sa vitesse en un dixième de seconde. Le son est lu par un processeur audio dédié (interpolation sur 4 points, anti-crénelage quand ça va vite) : il joue vraiment à l'envers et suit la main.
- **Affichage** : une forme d'onde zoomée qui défile sous la tête de lecture, 4 mesures avec la grille des temps et les mesures numérotées, basses en orange (pour caler les kicks à l'œil) ; le son entier en dessous (clic pour s'y placer) ; le plateau avec ses points stroboscopiques, le disque et son étiquette, et le bras de lecture.
- **Transition auto** (à côté du crossfader) : mixe du deck qui joue vers l'autre, en choisissant la meilleure façon. L'arrivant part pile sur la prochaine **phrase** de celui qui joue (8 mesures, ou 4 si attendre 8 mesures serait trop long), en phase. La transition dure **16 mesures** quand le son qui arrive commence calme (une intro), **8** sinon, moins si celui qui part se termine avant. L'arrivant entre sans basses et un peu filtré, le crossfader va au milieu, les **basses s'échangent** net sur la mesure du milieu, puis le partant s'éloigne (filtre passe-haut, aigus baissés) et s'arrête ; ses réglages reviennent au neutre. On voit les potentiomètres bouger. Sans tempo connu : un fondu de 8 secondes. Toucher les platines (crossfader, potentiomètre, disque, ▶) reprend la main ; un nouveau clic sur le bouton l'arrête.
  Le menu sous le bouton choisit le **style** de la transition (gardé avec le projet) : **Automatique** (ce qui précède), **Fondu long** (32 mesures, basses échangées à mi-parcours, pour les longues intros), **Rapide** (4 mesures), **Filtre** (8 mesures : l'arrivant s'ouvre depuis un passe-bas fermé pendant que le partant monte au passe-haut, basses échangées aux trois quarts), **Coupure nette** (bascule d'un coup, pile sur la prochaine phrase) et **Frein** (sur la prochaine phrase, le partant ralentit jusqu'à l'arrêt pendant que l'arrivant démarre). Sans tempo connu, la coupure et le frein ont lieu tout de suite, les fondus durent quelques secondes.
- **Table de mixage** (au milieu) : pour chaque deck, **Aigus**, **Médiums**, **Basses** (tout à gauche = coupé), un **Filtre** DJ (à gauche = passe-bas, à droite = passe-haut), le bouton **Casque** (pré-écoute) et le **fader** de volume ; entre les deux, le **casque** (mélange et volume) et la **Transition auto** ; dessous, un **crossfader** à puissance constante entre A et B.
- Le **tempo** affiché est celui que le deck joue. Pour un morceau entier, il est deviné d'après la durée (en supposant un nombre entier de mesures) : il peut être faux si le morceau a une intro ou une fin libre, coupez alors **Sync** et réglez au **Pitch** et au jog.

#### Bibliothèque de musiques

La liste au milieu des platines montre les morceaux d'un dossier de votre ordinateur (sous-dossiers compris) : MP3, WAV, FLAC, OGG, M4A…

- **Ouvrir un dossier…** : choisissez le dossier où sont vos morceaux, ou glissez-le sur la liste depuis l'explorateur de fichiers. Le navigateur les lit seulement : rien n'est copié, ni dans le navigateur ni dans vos fichiers de projet (seul le chemin du morceau est gardé).
- **Visite suivante** : la liste revient. Dans **Firefox**, le navigateur ne garde pas l'accès au dossier : cliquez sur **Rouvrir le dossier** (un clic) et choisissez-le à nouveau. Dans **Chrome** et **Edge**, l'accès est gardé : un clic suffit pour l'autoriser. Un deck qui avait un morceau le retrouve dès que le dossier est rouvert.
- **Chercher un morceau…** filtre la liste (nom ou sous-dossier). La lettre **A** ou **B** devant un morceau indique le deck où il est chargé ; sa durée s'affiche une fois qu'il a été chargé.
- **Contrôleur DJ** : la molette **BROWSE** fait défiler cette liste, **LOAD A** / **LOAD B** chargent le morceau choisi. Sans dossier ouvert, elle parcourt la bibliothèque de sons.

#### Pads et leurs modes

Chaque deck a **4 pads**. Les 4 boutons au-dessus choisissent ce qu'ils font ; l'aide sous les pads rappelle le mode en cours. Le mode se choisit à l'écran ou avec les boutons de mode du contrôleur DJ : les deux restent d'accord, chaque deck a le sien.

| Mode | Les pads |
|---|---|
| **Hot cue** | Un pad éteint mémorise l'endroit où en est le morceau ; un pad allumé y saute aussitôt et lance la lecture. Clic droit pour l'effacer. Les hot cues apparaissent en couleur sur les deux formes d'onde et sont enregistrés avec le projet ; charger un autre son les vide. |
| **Boucle** | 1, 2, 4 ou 8 mesures, répétées à partir du temps en cours, sur la grille du son (son tempo doit être connu). La partie qui se répète est éclairée en vert. Un nouvel appui sort de la boucle ; un hot cue aussi. |
| **Sampler** | Joue les sons d'une banque de pads par-dessus la musique : pads 1 à 4 de la banque sur le deck A, 5 à 8 sur le deck B. Un son en mode Maintien joue tant que le pad est tenu. La banque se choisit sous les pads (la 2 par défaut) ; c'est la même à l'écran et sur le contrôleur DJ, indépendante de celle de l'APC. |
| **Effets** | Tant que le pad est tenu : 1 coupe les basses, 2 filtre passe-haut, 3 filtre passe-bas. 4 freine le deck jusqu'à l'arrêt, comme une platine qu'on éteint. Changer de mode rend les réglages. |

- Sur l'APC, **Maj + REC** deux fois ouvre la page de potentiomètres des platines (K1-K3 = volume, basses, filtre du deck A ; K4-K6 = deck B ; K7 = crossfader ; K8 = master). Les platines ont leur voie de mixage (K6 sur les pages mixeur) et peuvent être enregistrées dans la timeline (source Platines).

### Contrôleur DJ

Un contrôleur DJ USB pilote les platines. Firefox demande l'autorisation MIDI au premier branchement.

**Contrôleur reconnu** : le **Party Mix** fonctionne dès qu'il est branché, sans réglage, LED comprises. Un message le confirme.

| Commande | Effet |
|---|---|
| **PLAY**, **CUE**, **SYNC** | Comme les boutons des decks ; leurs LED suivent l'état des decks. |
| **Fader de voie**, **TREBLE**, **BASS** | Volume, aigus et basses du deck. |
| **GAIN** | Filtre du deck : à gauche passe-bas, à droite passe-haut, au centre neutre. |
| **Pitch** | Vitesse ±8 %, quand Sync est coupé (avec Sync, la vitesse suit le tempo global). |
| **Jog wheel** | À l'arrêt, avance ou recule dans le son (le point de cue suit). En lecture, pousse ou freine un instant pour caler à l'oreille. |
| **SCRATCH** puis jog wheel | Le jog tient le disque et scratche ; il le relâche dès qu'il s'arrête de tourner. |
| **BROWSE**, **LOAD A / B** | Parcourt la bibliothèque de musiques (sans dossier ouvert : la bibliothèque de sons), charge le morceau choisi sur le deck. |
| **Crossfader**, **MASTER GAIN** | Crossfader et volume général. |
| **Bouton casque** (deck), **CUE MIX**, **CUE GAIN** | Pré-écoute du deck, mélange pré-écoute / master et volume du casque (voir **Casque** plus bas). |
| Boutons de mode **CUE**, **LOOP**, **SAMPLER**, **EFFECT** | Le mode des pads du deck, comme les boutons au-dessus des pads à l'écran (voir **Pads et leurs modes** plus haut). |
| **Pads**, mode **CUE** | Hot cues 1 à 4. |
| **Pads**, mode **LOOP** | Boucles de 1, 2, 4, 8 mesures. |
| **Pads**, mode **SAMPLER** | Pads 1 à 4 (deck A) et 5 à 8 (deck B) de la banque du sampler des platines, choisie sous les pads ou dans la liste des appareils (clic sur l'indicateur en haut à gauche, ligne **Sampler**). Elle est indépendante de celle de l'APC ; la banque 2 par défaut. |
| **Pads**, mode **EFFECT** | Tant qu'ils sont tenus : 1 coupe les basses, 2 filtre passe-haut, 3 filtre passe-bas ; 4 freine le deck jusqu'à l'arrêt. |

Le jeu de lumières se règle dans la liste des appareils (clic sur l'indicateur de l'en-tête), menu **Lumières** : **Tempo** (par défaut) clignote sur les temps du deck qu'on entend, avec une couleur par mesure (sans platine qui joue : sur les temps du projet, quand la timeline, une boîte à rythmes ou le séquenceur jouent) ; **Musique** bat avec le son de la sortie générale : la lumière 1 avec les basses, la 2 avec les médiums, la 3 avec les aigus. Chacune s'allume quand sa bande monte au-dessus de son niveau récent (un kick, une caisse claire, un charley) puis retombe, au lieu de rester allumée sur un morceau fort ; **Éteintes** les coupe. Le choix est gardé. Les boutons du contrôleur ne jouent jamais de note.

**Autre contrôleur** : dans la fenêtre **MIDI**, le **MIDI learn** propose toutes les commandes des platines : lecture, cue, sync, chargement, mode scratch, hot cues, volume, égaliseur, filtre, pitch, jog wheel, crossfader et parcours de la bibliothèque. Les jog wheels et les encodeurs envoient des crans relatifs, dans les deux codages courants. Une commande apprise garde la priorité sur un profil intégré.

### Casque

La pré-écoute permet d'entendre un deck au casque sans que la salle l'entende, pour préparer le morceau suivant.

- **Casque** sur la voie du deck, à la table de mixage (ou le bouton casque du contrôleur) : le deck part dans le casque, même fader fermé, avant le crossfader.
- **Mélange**, de Cue à Master (CUE MIX) : ce que joue le casque, des decks en pré-écoute seuls au master seul.
- **Volume du casque** (CUE GAIN).

Sous les platines, **Sorties audio (master, casque)** ouvre deux menus qui choisissent les sorties : **Master** (le master et le métronome) et **Casque**.

**Montage avec un contrôleur DJ** (casque branché sur le contrôleur, enceintes ou télé sur une autre carte) :

1. Dans Windows, choisissez la carte son du contrôleur comme **sortie par défaut**. Sa prise casque doit être sur ses sorties 3-4 et Windows doit pouvoir la configurer en **quadriphonique** (Panneau de configuration > Son > Configurer).
2. Rechargez RaveBench. Le casque passe tout seul sur les sorties 3-4 (**Automatique**).
3. Dans **Master**, choisissez **Autre carte son…** puis la carte des enceintes ou de la télé (HDMI).

Firefox ne sait envoyer que de la stéréo vers une carte qui n'est pas la sortie de Windows : la prise casque d'un contrôleur DJ (sorties 3-4) doit donc être la sortie de Windows. Le master sur une autre carte a un léger retard.

**Carte vue en 3.1 par Windows** (par exemple le Party Mix : sa prise casque correspond au centre et au caisson de basses) : les navigateurs envoient 4 canaux en quadriphonique, et Windows rabat les canaux 3-4 sur les sorties 1-2. La prise casque du contrôleur reste alors muette. Branchez plutôt le casque sur **la prise casque de l'ordinateur** : laissez la sortie de Windows sur les enceintes ou la télé, et choisissez la carte de l'ordinateur dans **Casque** (**Autre carte son…**).

| Choix | Sortie du casque |
|---|---|
| **Automatique** | Quand un contrôleur DJ est branché et que la sortie de Windows est sa carte son à 4 canaux : ses sorties 3-4. |
| **Sortie de Windows, canaux 3-4** | Les sorties 3-4 de la sortie de Windows, si elle a 4 canaux. |
| **Autre carte son…** | Une autre carte que la sortie de Windows, choisie dans une fenêtre du navigateur et gardée pour les visites suivantes. Sous Firefox, en stéréo seulement (sorties 1-2). |
| **Pas de casque** | Pré-écoute coupée. |

Pour une autre carte son, le menu voisin choisit ses **sorties 3-4** (prise casque d'un contrôleur DJ, 1-2 étant sa sortie master) ou ses **sorties 1-2**. **Tester** joue deux bips dans le casque seulement : si vous n'entendez rien, essayez les autres sorties.

Le casque sur une autre carte a un léger retard (quelques centièmes de seconde) : il ne gêne pas pour caler un morceau à l'oreille.

## Lanceur de clips

[![Lanceur de clips : 8 colonnes (les pistes de la démo 3) et 5 lignes de clips, la première ligne en train de jouer](../screenshots/launcher-fr.png)](../screenshots/launcher-fr.png)

Jouez le morceau en direct, clip par clip, comme sur scène. La fenêtre **Lanceur** (barre des plugins, groupe Studio) a **8 colonnes**, les 8 premières pistes de la timeline, et **5 lignes** de cases.

- **Remplir une case** : glissez-y un son de la bibliothèque, ou clic droit sur un bloc de la timeline › **Envoyer vers…** › **Lanceur**, puis cliquez sur la case voulue dans la grille (les cases occupées montrent leur son). Clic droit sur une case pour la vider.
- **Lancer** : un clic sur une case la fait tourner **en boucle à partir de la mesure suivante**, à la place du clip qui tournait dans sa colonne (une case qui attend sa mesure clignote). Elle passe par les potentiomètres et les effets d'insert de sa piste.
- **Ligne N** lance toute une ligne ; le carré ■ d'une colonne l'arrête ; **Tout arrêter** arrête tous les clips à la mesure suivante. **Panique** coupe tout immédiatement.
- Les clips suivent les mesures de la timeline quand elle joue (et la grille de la TR-909) ; sinon, le premier clip lancé part tout de suite et donne les mesures.
- **Grille APC = lanceur** : les **40 pads** de l'APC deviennent les cases (rangée du haut = ligne 1), **SCENE LAUNCH 1-5** lancent les lignes, **STOP ALL** arrête tous les clips, **Maj + pad** arrête sa colonne. Les LED montrent les cases pleines, celle qui joue (pulsation) et celle qui attend (clignotement rapide).
- Les cases sont enregistrées avec le projet et s'annulent avec Ctrl+Z.

## Scènes

[![Fenêtre Scènes avec des scènes enregistrées, et les effets de performance](../screenshots/scenes-fr.png)](../screenshots/scenes-fr.png)

40 scènes disposées comme la grille de l'APC (1-8 en bas). Une scène mémorise :
- les boucles lancées ;
- le pattern de la TR-909 et ses instruments muets ;
- les niveaux, panoramiques, envois, muets et solos de la table de mixage ;
- le preset du synthé, le tempo, et l'état lecture ou arrêt.

- **Lancer** : clic sur une scène. Tout bascule **à la mesure suivante** : les nouvelles boucles démarrent, les autres s'arrêtent, les patterns changent et le mixeur suit.
- **Mémoriser** l'état actuel : Maj + clic, ou activez le **Mode mémorisation**. Un clic droit efface une scène.
- **APC** : **Maj + STOP ALL CLIPS** transforme la grille de pads en 40 scènes. Pad = lancer, Maj + pad = enregistrer, Maj + STOP ALL CLIPS à nouveau (ou un bouton SCENE LAUNCH) pour revenir. LEDs : vert = enregistrée, rouge = en cours, clignotant = en attente de la mesure suivante.

## Visualiseur

[![Visualiseur, mode Paysage 3D : une grille synthwave dont le relief est le spectre, sous un soleil rayé](../screenshots/viz3d-fr.png)](../screenshots/viz3d-fr.png)

Un clin d'œil à Winamp, dans le groupe **Studio** : des visualisations de la musique qui suivent la sortie générale, faites pour être projetées en **plein écran** pendant un live.

- **Spectre** : des barres de LED des graves aux aigus (vert, jaune, rouge) avec des crêtes qui retombent doucement, et leur reflet.
- **Oscilloscope** : la forme d'onde lumineuse avec sa traînée, et une figure stéréo dans le coin.
- **Milk** : chaque image est réinjectée, zoomée et tournée, sous un cercle fait de la forme d'onde et des formes qui tournent : tourbillons et traînées qui cognent à chaque kick.
- **Vumètres** : deux vumètres à aiguille façon hi-fi (gauche / droite, avec voyants de crête) et une barre de LED par voie de mixage et pour le master.
- **Texte qui cogne** : vos propres mots (séparés par des virgules), un par mesure, écrasés sur chaque kick avec des couleurs séparées.
- **3D (WebGL)** : un **tunnel** de néons qui défile au tempo, un **paysage** synthwave dont le relief est le spectre des deux dernières mesures, un **blob** (une sphère déformée par le son), l'**hyperespace** (des étoiles qui filent vers vous, un saut à chaque kick), une **fractale 3D** (un vol dans une éponge de Menger infinie) et des **lasers** qui balaient la fumée au-dessus d'une foule qui saute.
- **Particules** (une sphère de points qui éclate à chaque kick), **barres Amiga** avec défileur sinusoïdal, **spectrogramme**, et d'autres modes 3D / GPU : **ville de spectre** (des tours de néon faites de l'historique du spectre), **mur de LED**, **metaballs**, **plasma**, **rotozoomer**, **fluide** et **réaction-diffusion**.
- **Filtres empilables** sur n'importe quel mode : **CRT**, **kaléidoscope**, **glitch** et **stroboscope** (3 flashs par seconde au plus). Changer de mode fait une transition (fondu, zoom ou bandes).
- **Potentiomètres** (à l'écran, et sur l'APC quand la fenêtre est active) : vitesse, teinte, force des flashs, sensibilité et quantité de chaque filtre.
- **Détection du drop** : quand les graves reviennent après un break, l'image explose (et change de mode en Auto).
- **Projecteur** : les visuels seuls dans une **deuxième fenêtre**, à glisser sur l'écran du projecteur et à mettre en plein écran (double-clic) pendant que vous continuez de jouer dans la fenêtre principale.
- Les couleurs avancent avec le tempo et chaque **kick** fait un flash. **Auto** change de mode toutes les 8 mesures. **Plein écran** (ou F, ou un double-clic) : un clic passe au mode suivant, Échap pour sortir. Les touches 1 à 9 et 0 choisissent le mode. Rien n'est dessiné quand la fenêtre est fermée.

## Fenêtres des plugins

La barre sous l'en-tête ouvre et ferme les plugins, en quatre groupes : **Instruments** (Pads, TR-909, TB-303, Synthé, Synthé à oscillateurs, Platines), **Outils** (Piano roll, Éditeur de pad, Designer de kick, Designer d'effet, Générateur, Breizh generator), **Studio** (Mixeur, Bus, Câblage, Lanceur, Scènes, Performance, Visualiseur) et **Système** (MIDI : claviers, MIDI learn, moniteur). Chacun s'ouvre dans une fenêtre au-dessus de la timeline :
- Chaque fenêtre a une barre de titre : le **titre** à gauche, **?** et **✕** à droite.
- La **fenêtre active** (au premier plan) est mise en valeur ; les fenêtres s'ouvrent et se ferment avec une transition 3D.
- **Déplacez**-la par sa barre de titre, **redimensionnez**-la par son coin en bas à droite ; elle **s'aimante** aux bords de l'écran et aux autres fenêtres.
- **?** ouvre l'**aide** du contenu de la fenêtre, à côté d'elle (**?** à nouveau, ✕ ou Échap la ferme).
- **✕** la ferme ; les fenêtres utilisées sont mémorisées avec leur position.
- Un instrument qui continue de jouer alors que sa fenêtre est fermée (TR-909, TR-808, TB-303, séquenceur pas à pas, platines, pads, lanceur) fait **clignoter son bouton** dans la barre : un clic rouvre sa fenêtre.
- Les outils dont on peut enregistrer les réglages (instruments, générateurs, designers, mixeur, câblage, scènes, platines, lanceur, bus, visualiseur, MIDI ; la banque pour Pads et Banques) ont aussi des boutons **⤒ Importer / ⤓ Exporter** dans leur barre de titre (voir [Fichiers](fichiers.md)).
- Le bouton **Réorganiser les fenêtres** (quatre carrés, dans l'en-tête) les remet à leur place et à leur taille de départ.

---

← [Mixage et effets](mixage.md) · [Sommaire](README.md) · [Fichiers et enregistrement](fichiers.md) →
