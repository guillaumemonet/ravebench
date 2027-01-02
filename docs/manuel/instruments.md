# Instruments

← [Timeline, bibliothèque et piano roll](timeline.md) · [Sommaire](README.md) · [Générateur : accords et mélodie](generateur.md) →

TR-909, TR-808, séquenceur pas à pas, TB-303, synthé en couches, synthé à oscillateurs et designer de kick.

## TR-909

[![Fenêtre TR-909 : séquenceur 16 pas, et les potentiomètres avec la distorsion par instrument](../screenshots/tr-fr.png)](../screenshots/tr-fr.png)

Une émulation de la Roland TR-909 avec ses 11 instruments : grosse caisse, caisse claire, 3 toms, rim shot, clap, charley fermé et ouvert, crash, ride. Chacun est synthétisé en direct, comme les circuits analogiques de la machine d'origine.

**Potentiomètres** (sous la grille de la fenêtre TR-909 ; aussi sur les potentiomètres de l'APC quand la fenêtre est active, ou avec Maj + PLAY) :

| K1-K4 | K5 | K6 | K7 | K8 |
|---|---|---|---|---|
| Paramètres de l'instrument choisi (ex. BD : Accord, Attaque, Déclin, Niveau) | **Drive** : quantité de distorsion | **Forme** : Douce, Dure, Lampe, Repli (wavefolder), Crush (réduction de bits) | Shuffle | Volume 909 |

Chaque instrument a sa propre distorsion. La grosse caisse démarre avec une saturation « Lampe », pour le son gabber. La quantité d'accent se règle avec le curseur à l'écran.

**Aléatoire** écrit un nouveau groove dans le pattern affiché, dans un style tiré au hasard (gabber, hardcore, techno, rave, breakbeat, hardstyle) : le squelette du style (grosse caisse, clap, charleys), puis parfois des ghost notes, un fill sur le dernier temps et un crash. Sur la TR-808, les styles sont électro, house, trap, Miami bass et hip-hop. Ctrl+Z ramène le pattern précédent.

**Kits de son** (menu au-dessus de la grille) : les réglages des 11 instruments d'un coup, distorsion comprise : **Hardcore** (Gabber, Rotterdam, Early hardcore, Doef, Écrêté, Terror, Industriel), **Classique** (909 propre, House, Techno) et **FX** (Lo-fi écrasé, Replié). Tourner un potentiomètre rend le son personnalisé ; tapez un nom, choisissez une catégorie et **Garder** pour garder le vôtre (★ dans le menu) ; le menu **⋯** le renomme, le duplique, l'exporte ou le supprime (voir [Fichiers](fichiers.md)). Les patterns ne font pas partie d'un kit.

**Séquenceur** : 16 pas et 8 patterns, dont 4 préréglés (gabber, rave, breakbeat, roulement de grosse caisse). Il suit le même tempo et la même grille de mesures que les boucles, donc il reste calé avec elles. Un changement de pattern attend la mesure suivante. À l'écran, un clic sur un pas fait défiler note → accent → silence, et un clic sur le nom d'un instrument le joue et le sélectionne.

**Grille de l'APC en mode 909** (Maj + PLAY) :

| Rangée | Pads |
|---|---|
| 1-2 | Les 16 pas de l'instrument choisi (rouge = tête de lecture, vert = note, jaune = accent) |
| 3 | BD, SD, LT, MT, HT, RS, HC, CH : jouer et sélectionner |
| 4 | OH, CR, RD, puis **Accent** (les pas posés sont accentués), **Effacer** (vide l'instrument), **Muet** |
| 5 | Patterns 1 à 8 |

Un appui sur un bouton SCENE LAUNCH ramène la grille aux pads du sampler.

## TR-808

[![Fenêtre TR-808 : les 13 instruments sur le séquenceur 16 pas, et leurs potentiomètres](../screenshots/tr8-fr.png)](../screenshots/tr8-fr.png)

Une émulation de la Roland TR-808 avec ses 13 instruments : grosse caisse (résonateur à longue tenue, du coup sec au « boom »), caisse claire à deux oscillateurs, 3 toms, rim shot, clap, charley fermé et ouvert, cymbale (les charleys et la cymbale sont faits de six oscillateurs carrés, comme sur la machine), cloche, claves et maracas.

La fenêtre fonctionne exactement comme celle de la TR-909 (le même code les construit) : 16 pas, 8 patterns, accent, shuffle, kits de son, une distorsion par instrument (Drive, Forme) et les mêmes potentiomètres.

| K1-K4 | K5 | K6 | K7 | K8 |
|---|---|---|---|---|
| Paramètres de l'instrument choisi (ex. BD : Accord, Timbre, Déclin, Niveau) | **Drive** | **Forme** | Shuffle | Volume 808 |

- **Patterns de départ** : électro, boom bap, hardcore à la 808, percussions (cloche, claves, toms, maracas).
- **Kits** : **Classique** (808 propre, Électro, Hip-hop, Basse longue), **Hardcore** (Boom saturé, Gabber 808, Distordu) et **FX** (Lo-fi écrasé, Replié). Vos kits (★) s'enregistrent comme ceux de la 909.
- **Grille de l'APC** (Maj + PLAY) : elle pilote la boîte à rythmes dont vous avez utilisé la fenêtre en dernier. Pour la 808 : rangées 1-2 = les 16 pas, rangées 3-4 = les 13 instruments puis **Accent**, **Effacer**, **Muet**, rangée 5 = patterns.
- La 808 a sa **voie dans la table de mixage** (dans la fenêtre Mixeur ; les pages mixeur de l'APC gardent les sept premières voies), s'**enregistre en audio** sur une piste (source TR-808), joue un **appareil MIDI** (plan de batterie General MIDI) et ses patterns font partie des **scènes**. Sa grosse caisse déclenche le sidechain.

### Blocs de batterie sur la timeline (TR-909 et TR-808)

- **Vers la timeline** (dans la fenêtre TR-909 ou TR-808) pose le motif affiché et son kit sur la timeline en **bloc de batterie** de 4 mesures, à la mesure de la tête de lecture, sur la piste armée ou la première libre. Il est joué par la même boîte à rythmes (mêmes voix, accent, shuffle, volume), sur la voie TR-909 ou TR-808 du mixeur, se répète quand vous l'allongez, suit la piste de tempo et sonne pareil en lecture, dans l'export WAV et dans les stems ; sa grosse caisse déclenche le sidechain.
- **Double-cliquez** sur le bloc (ou **Ouvrir dans la TR-909 / TR-808** dans son menu) pour le modifier dans la fenêtre de la machine : la grille, l'accent, les potentiomètres et les kits modifient alors le bloc, pas les 8 motifs (**Valider les modifications** les garde, en une seule étape pour Annuler ; **Annuler** remet le bloc comme avant). Un changement pendant la lecture s'entend au passage suivant. Une copie est indépendante ; une coupe garde la suite du motif au bon pas.
- **Changer en bloc TR-909 / TR-808** (menu d'un bloc de notes) : les notes deviennent un motif de 16 pas d'après la carte de batterie General MIDI (grosse caisse 36, caisse claire 38, clap 39, charley fermé 42, charley ouvert 46, crash 49, ride 51… ; les notes voisines vont à l'instrument le plus proche, les notes fortes = accent). Un message indique combien de notes ont été perdues ou déplacées. **Changer en bloc de notes** et **Exporter en fichier MIDI** (canal 10) redonnent les mêmes notes ; un aller-retour redonne le même motif.
- **Enregistrement** (source TR-909 ou TR-808) : **Enr. : audio** enregistre le son, **Enr. : motif** change les pas joués en blocs de batterie.

## Séquenceur pas à pas

[![Séquenceur pas à pas : une ligne par son de pad, 16 pas, patterns et longueur](../screenshots/seq-fr.png)](../screenshots/seq-fr.png)

Un séquenceur pour **n'importe quel son** : une ligne par son, pris sur un pad (de n'importe quelle banque) ou dans la bibliothèque, 16, 32 ou 64 pas, 8 patterns. Il utilise la même horloge que les boîtes à rythmes : même tempo, même grille de mesures, même shuffle, et un changement de pattern attend la fin du pattern en cours. Chaque ligne joue avec les réglages du pad d'où elle vient (volume, hauteur, filtre, envois, effets de piste) et les kicks pilotent le sidechain.

**Une ligne garde son son.** Elle prend le son et les réglages de son pad au moment où vous la créez, puis les garde : si vous changez ce pad ensuite, la ligne (et le bloc séquenceur posé sur la timeline, et le motif rangé dans la bibliothèque) sonne toujours pareil. Son nom affiche alors **≠** ; choisissez à nouveau le pad (bouton **pad**) pour reprendre ses nouveaux son et réglages. Les lignes des projets d'avant prennent le son de leur pad à l'ouverture : elles sonnent comme avant.

- **Pas** : un clic fait défiler note → accent → silence ; **glisser** peint la même valeur sur plusieurs pas. Un clic sur le **nom d'une ligne** joue son son.
- **Lignes** : **Ajouter une ligne** prend le pad sélectionné ; le bouton **pad** d'une ligne ouvre la grille des pads (celle de « Envoyer vers… ») pour choisir son son dans n'importe quelle banque ; **couper** et **supprimer**. Un son de la bibliothèque aussi : clic droit dessus › **Séquenceur pas à pas (une nouvelle ligne)** (réglages d'un pad neuf). Chaque pattern a ses propres lignes (jusqu'à 32).
- **Pas 16 / 32 / 64** (1, 2 ou 4 mesures) : en allongeant un pattern, ce qui est écrit se répète ; les boutons **Mesure 1-4** montrent chaque partie.
- **Poser sur la timeline** : le pattern devient un **bloc séquenceur** à la mesure de la tête de lecture, sur la piste armée ou la première libre, répété de 1 à 8 fois (**Répéter**). Il joue les pads (leurs réglages et leurs sorties) dans la piste, avec l'accent et le shuffle du pattern ; les pads de kick déclenchent le sidechain. **Double-cliquez** dessus (ou **Ouvrir dans le séquenceur pas à pas** dans son menu) pour le modifier dans la fenêtre du séquenceur : la grille, les lignes, la longueur, l'accent et le shuffle modifient alors le bloc, pas les 8 patterns (**Valider les modifications** les garde, en une seule étape pour Annuler ; **Annuler** remet le bloc comme avant) ; un changement pendant la lecture s'entend au passage suivant. Une copie est indépendante, une coupe garde la suite du motif. **Changer en blocs de pads** (menu du bloc) redonne l'ancienne disposition : un bloc de pad par coup, une piste par ligne, chacun arrêté au coup suivant du même pad.
- **Enregistrer en jouant** : choisissez la source **Séquenceur pas à pas** sur une piste armée ; il démarre avec l'enregistrement et ses coups deviennent des blocs de pads, avec leur force (un bloc audio pour une ligne dont le son n'est plus celui de son pad).
- Les **scènes** retiennent son pattern et s'il joue ; ses patterns s'annulent avec Ctrl+Z et s'exportent dans un fichier (⤒ / ⤓).
- Le [découpeur de breaks](pads.md#découpeur-de-breaks) remplit un pattern avec les coups d'un break.

## TB-303

[![Fenêtre TB-303 : grille avec octaves, accents et slides, et ses potentiomètres](../screenshots/acid-fr.png)](../screenshots/acid-fr.png)

Une ligne de basse acid façon Roland TB-303, synthétisée en direct : oscillateur (scie ou carré), filtre passe-bas 24 dB résonant piloté par une enveloppe, accent, slide, puis distorsion avec les 5 formes de la 909.

- **Grille** : 16 pas (doubles-croches ; **Pas** règle la longueur du motif, de 1 à 64) × une octave de fa à fa aigu. Clic sur une case pour poser une note, un second clic pour un silence. Les lignes **Oct + / Oct −** décalent un pas d'une octave, **Accent** le rend plus fort avec un filtre plus claquant, **Slide** glisse vers la note suivante sans relancer l'enveloppe (le fameux « squelch »).
- **Presets de son** : 18 sons tout prêts en 4 catégories : **Acid** (classique, squelch, screamer, Rotterdam, acid années 90, hoover), **Basse** (caoutchouc, sub, roulante sombre, basse doef), **Lead** (lead scie, couinement, lead gabber, alarme) et **FX** (laser, sirène, écrasée, zap). Tourner un potentiomètre rend le son personnalisé ; donnez-lui un nom et une catégorie puis **Garder** pour garder vos propres presets (★) ; ils restent à vous, et le menu **⋯** les renomme, les duplique, les exporte ou les supprime.
- **Potentiomètres** : accord, coupure, résonance, quantité d'enveloppe, déclin, accent, **slide** (durée du glissé entre notes liées), drive, forme, volume. Sur l'APC, **Maj + REC** ouvre la page de potentiomètres TB-303 (K1 coupure … K8 volume).
- **8 patterns**, dont 4 tout prêts en fa mineur (acid gabber, roulement de doubles-croches, glissés « squelch », minimal à contretemps). Un changement de pattern attend la mesure suivante. **Aléatoire** écrit une nouvelle ligne acid en fa mineur qui sonne comme telle : un motif court qui revient, varie et se résout sur la tonique, sous l'une de quatre formes (pédale sur la tonique avec des notes qui répondent et des sauts d'octave, riff, arpège d'un accord, question-réponse), sur un rythme acid classique, en mineur naturel, phrygien ou mineur harmonique, avec des accents surtout sur les contretemps et des glissés entre notes proches ; **Effacer** vide le pattern.
- **Suivre la 909** (activé par défaut) : la 303 joue sur l'horloge de la TR-909, shuffle compris, et ▶ lance les deux. Désactivez-le pour jouer la 303 seule, sur la grille des mesures des boucles.
- **Saisie** : activez **Saisie** et jouez la ligne au clavier de l'APC (ou de l'ordinateur). Chaque note va dans le pas choisi et le curseur avance ; une frappe forte ajoute un accent, **Silence** laisse un pas vide, un clic sur un numéro de pas déplace le curseur.
- La 303 a sa propre **voie de mixage** (K5 sur les pages de potentiomètres du mixeur), est baissée par le **sidechain** avec les sons mélodiques, est gardée dans les **scènes** (pattern et marche) et peut être **enregistrée** dans la timeline (source TB-303) : **Enr. : audio** enregistre le son, **Enr. : motif** change les pas joués en blocs 303 que vous pouvez modifier de nouveau.

### Blocs 303 sur la timeline

- **Vers la timeline** pose le motif affiché et le son de la 303 sur la timeline en **bloc 303** : 4 mesures à la mesure de la tête de lecture (ou un nombre entier de motifs s'ils ne tombent pas juste), sur la piste armée ou la première libre. Il est joué par le même moteur que la 303, sur la voie TB-303 du mixeur, et se répète quand vous l'allongez. Il suit la piste de tempo et sonne pareil en lecture, dans l'export WAV et dans les stems.
- **Double-cliquez** sur le bloc (ou **Ouvrir dans la 303** dans son menu) pour le modifier dans la fenêtre de la 303 : un bandeau indique le bloc en cours ; la grille, la longueur, les potentiomètres et les presets de son modifient alors le bloc, pas vos 8 motifs. **Valider les modifications** les garde, en une seule étape pour Annuler ; **Annuler** remet le bloc tel qu'il était à l'ouverture. Ouvrir un autre bloc valide les modifications du premier ; fermer la fenêtre laisse la modification en cours. Pendant la lecture, le morceau prend le changement. Une copie de bloc est indépendante ; couper un bloc en deux garde la suite du motif au bon pas.
- **Automation** : le menu d'automation de la piste a un groupe **TB-303** (coupure, résonance, enveloppe, déclin, drive) dès que la piste contient un bloc 303. La courbe est lue à chaque pas (drive : au début de chaque phrase) ; sans courbe, chaque bloc garde ses propres réglages.
- **Changer en bloc 303** (menu d'un bloc de notes) : les notes deviennent un motif de 303 sur une grille à la double croche, une note par pas (la plus forte, puis la plus aiguë), notes liées ou qui se chevauchent = glissé, notes fortes (vélocité au-dessus de 85 %) = accent, notes hors de fa1–fa4 déplacées d'une octave. Un message indique combien de notes ont été perdues ou déplacées. **Changer en bloc de notes** fait l'inverse (les mêmes notes, jouées par le synthé et modifiées dans le piano roll), et **Exporter en fichier MIDI** écrit les notes du bloc ; rouvertes puis changées en bloc 303, elles redonnent le même motif.

## Synthé

[![Fenêtre Synthé : familles, presets, potentiomètres d'expression, accords et arpégiateur](../screenshots/synth-fr.png)](../screenshots/synth-fr.png)

Le clavier joue un synthé en couches pensé pour le hardcore : chaque preset empile jusqu'à 3 **couches** d'oscillateurs (scie, carré, triangle, sinus ou impulsion, chacune avec son unisson, son octave et son niveau), avec des **formants** (résonance de caisse des cordes, voyelles « a » / « o » des chœurs), un **ensemble** stéréo, l'unisson étalé dans la stéréo, et un vibrato qui arrive après un instant.

**56 presets en 13 familles** (fenêtre Synthé, ou **Maj + touche blanche** sur l'APC = preset de la famille, **Maj + do# / ré#** = famille précédente / suivante) :

| Famille | Presets |
|---|---|
| Cordes | Épiques, Sombres, Staccato, Vintage, Aiguës |
| Nappes | Arène, Sombre, Chaude, De verre, Balayée |
| Chœurs | Rave, « Ooh », Sombre, Chœur d'hommes |
| Supersaw | Uplifting, Lead hardstyle, Nappe, Stab |
| Hoovers | Hoover, Mentasm, Hoover années 90 |
| Leads | Init, Acid 303, Screech, Horn, Lead gabber, Lead désaccordé, Lead alarme |
| Basses | Distordue, Reese, Sub |
| Stabs | Rave, Belge, Coup d'orchestre, Stab hardcore |
| Claviers | Piano rave, Orgue, Piano sombre, Piano étouffé, Piano sous l'eau, Piano désaccordé |
| Breizh | Bombarde, Pupitre de bombardes, Biniou kozh, Cornemuse, Bagad (pupitre), Bourdon |
| Guitares | Guitare lead, Guitare rythmique, Guitare étouffée |
| Cuivres | Pupitre de cuivres, Cors, Corne de guerre |
| Effets | Kick accordé, Sirène, Laser, Sirène rave |

**Guitares** : une corde pincée calculée note par note (bruit du médiator, position du médiator, force de frappe), puis un ampli (saturation, égaliseur, baffle) : le même que l'effet d'insert **Ampli** (voir [Mixage](mixage.md)).
- **Guitare lead** (ré3 à ré6) : la note tenue chante, le vibrato arrive après l'attaque, deux notes liées dans un bloc glissent de l'une à l'autre ; chaque note a son ampli, des tierces restent propres.
- **Guitare rythmique** (ré2 à ré4) : power chords ouverts, attaque franche, médiums pleins, fin de note nette ; les notes d'une piste passent dans le même ampli, comme un vrai accord saturé.
- **Guitare étouffée** (ré2 à ré4) : jeu étouffé de la paume, sec et percussif, pour les riffs rapides et les galops.

**Pianos sombres** (cordes frappées, note par note, sensibles à la vélocité : plus fort et plus brillant quand on frappe fort ; les graves durent plus longtemps que les aigus) :
- **Piano sombre** : marteaux feutrés, deux cordes par note légèrement désaccordées ;
- **Piano étouffé** : un feutre entre les marteaux et les cordes, court et sourd ;
- **Piano sous l'eau** : très sourd, la hauteur ondule lentement, beaucoup de réverbération.
- **Piano désaccordé** : un vieux piano à l'abandon. Chaque note est fausse à sa façon (jusqu'à ±15 centièmes, toujours le même écart pour la même touche), une deuxième corde 9 à 22 centièmes plus bas bat contre la première, et la hauteur pleure lentement. Même son en lecture et à l'export.

**Cuivres et chœur d'hommes** (polyphoniques, faits pour tenir) :
- **Pupitre de cuivres** (trombones et trompettes) et **Cors** : le timbre s'ouvre avec la vélocité, puis pendant la tenue (crescendo : le son s'ouvre et monte) ;
- **Corne de guerre** : grave et longue, elle part sous sa note et y monte (une touche joue une octave plus bas) ;
- **Chœur d'hommes** (ré2 à ré4) : voyelles « o » et « a » d'hommes, plusieurs chanteurs qui n'attaquent pas ensemble et ne sont jamais tout à fait justes, sans brillance « pop ».

La vélocité change l'attaque et la brillance. Chaque note d'un bloc a ses petites différences (attaque, justesse, prise), toujours les mêmes à chaque lecture et dans l'export : le même riff copié sur deux pistes, une à gauche, une à droite, sonne comme deux prises.

**8 potentiomètres d'expression**, adaptés à la famille (dans la fenêtre Synthé et sur la page Synthé de l'APC) :
- cordes, nappes, chœurs, supersaw, stabs, claviers, guitares, cuivres : Brillance, Résonance, Attaque, Relâche, **Largeur**, **Vibrato**, **Ensemble**, Réverb ;
- hoovers, leads, basses, effets : Brillance, Résonance, Attaque, Relâche, Saturation, **Glissé**, Désaccord, Réverb.

Double-clic sur un potentiomètre de la fenêtre Synthé pour revenir à la valeur du preset.

**Vos presets** : le menu sous les presets les liste tous par famille. Tourner un potentiomètre rend le son personnalisé ; tapez un nom, choisissez une catégorie et **Garder** pour garder le vôtre (★ dans le menu) ; le menu **⋯** le renomme, le duplique, l'exporte ou le supprime (voir [Fichiers](fichiers.md)). Un preset personnel garde son son de départ et vos 8 potentiomètres.

### Accords et arpégiateur

Sous les potentiomètres de la fenêtre Synthé :
- **Accords** : une touche joue un accord complet : mineur, majeur, sus2, sus4, mineur 7, quinte ou octave. **Dans la tonalité (fa mineur)** construit sur chaque touche l'accord juste de la gamme (fa → fa m, sol# → lab, do# → réb, ré# → mib…), pour rester accordé avec les banques.
- **Arpège** : les notes tenues (ou l'accord) sont jouées l'une après l'autre, calées sur le tempo et sur la même grille que les boucles. Vitesse 1/8, 1/16 ou 1/32 ; ordre montant, descendant, montant-descendant, aléatoire ou joué ; étendue de 1 à 3 octaves ; durée des notes ; **Tenue** garde l'arpège quand on lâche les touches (la touche suivante en commence un nouveau).
- Sur l'APC : **Maj + fa#** = type d'accord suivant, **Maj + sol#** = arpège oui / non, **Maj + la#** = vitesse de l'arpège.

Quand la timeline enregistre le synthé, les accords et les notes de l'arpège sont enregistrés aussi, dans le bloc de notes de la prise.

## Synthé à oscillateurs

[![Synthé à oscillateurs : liste des presets, trois oscillateurs, bruit / anneau / FM / enveloppe de hauteur, filtre, deux enveloppes, LFO calé sur le tempo, réglages de voix et clavier](../screenshots/osc-fr.png)](../screenshots/osc-fr.png)

Un synthé façon analogique pour fabriquer vos propres sons, à côté du synthé en couches.

- **Quel synthé joue le clavier** : le clavier de l'APC (et celui de l'ordinateur) joue le synthé de la **fenêtre active**. Cliquez sur la fenêtre Synthé à oscillateurs pour le jouer, sur la fenêtre Synthé pour revenir (« Fenêtre active (ici) » montre lequel est joué). Le mode accords et l'arpégiateur marchent avec les deux.
- **Clavier MIDI** (en haut des fenêtres Synthé et Synthé à oscillateurs) : **Fenêtre active**, ou un appareil branché, qui joue alors ce synthé où que vous soyez (c'est la même association que dans la [liste des appareils](apc.md#appareils-branchés)). Le **clavier à l'écran** du synthé prend le nombre de touches de cet appareil (25, 32, 37, 49, 61, 76 ou 88 : deviné d'après son nom, réglable dans la liste des appareils) ; sans appareil, 25 touches.
- **3 oscillateurs** : scie, impulsion (avec sa **largeur**), triangle ou sinus ; octave, demi-ton, désaccord fin, niveau, **unisson** (jusqu'à 7 copies désaccordées, étalées en stéréo) et leur désaccord.
- **Bruit, modulation en anneau** (osc 1 × osc 2), **FM** (l'osc 3 module l'osc 1, pour les screechs et les cloches) et une **enveloppe de hauteur** (chaque note part plus haut ou plus bas et glisse jusqu'à sa hauteur : lasers, hoovers).
- **Filtre** : passe-bas, passe-haut ou passe-bande, **12 ou 24 dB**, coupure, résonance, quantité d'enveloppe (négative, elle le ferme), suivi du clavier, saturation avant le filtre.
- **Deux enveloppes ADSR** (filtre et volume), dessinées au-dessus de leurs potentiomètres.
- **LFO calé sur le tempo** : sinus, triangle, scie ou carré, de 1/1 à 1/32 avec les triolets, sur la hauteur, le filtre, la largeur d'impulsion ou le volume.
- **Voix** : polyphonique (8 notes), mono ou legato (pas de nouvelle attaque entre notes liées), glissé, largeur stéréo, volume.
- **46 presets en 6 catégories**, dans la liste à gauche de la fenêtre (**Tous**, une catégorie, ou **★ Les vôtres**) et dans le menu au-dessus :

| Catégorie | Presets |
|---|---|
| Lead | Init, Hoover, Screech FM, Lead gabber, Hoover années 90, Lead trance, Lead carré, Screech hardstyle, Hoover sombre, Lead 8 bits, Sifflet |
| Basse | Reese, Basse acid, Sub, Wobble, Basse distordue, Basse analogique, Basse FM, Basse roulante, Grondement techno, Basse électro |
| Stab | Stab cuivré, Stab mentasm, Stab rave, Stab accord mineur, Stab hardcore |
| Nappe | Supersaw, Nappe, Nappe de cordes, Nappe sombre, Nappe de verre, Chœur, Nappe balayée |
| Clavier | Pluck, Orgue house, Cloche, Piano électrique, Pluck trance, Marimba |
| FX | Laser, Alarme, Montée, Sirène, Zap, Souffle balayé, Descente |

  Tourner un potentiomètre rend le son personnalisé ; tapez un nom, choisissez une catégorie et **Garder** pour garder le vôtre (★ dans la liste et le menu) ; le menu **⋯** le renomme, le duplique, l'exporte ou le supprime (voir [Fichiers](fichiers.md)).
- **Clavier à l'écran** en bas de la fenêtre : cliquez sur une touche pour jouer le synthé ; **+** / **−** le décalent d'une octave (le clavier de la fenêtre Synthé suit).
- **Potentiomètres de l'APC** : K1-K8 = coupure, résonance, enveloppe du filtre, déclin du filtre, saturation, quantité du LFO, relâche, volume (marqués à l'écran) quand la fenêtre est active.
- Il a sa propre **voie de mixage** (K7 sur les pages mixeur), se câble dans la fenêtre **Câblage** et est baissé par le **sidechain** comme le synthé. Ce que vous enregistrez dessus devient un bloc de notes avec son son, et dans le **piano roll** tout bloc de notes peut prendre un de ses presets.

## Designer de kick

[![Designer de kick : presets, 12 potentiomètres et la forme d'onde](../screenshots/kick-fr.png)](../screenshots/kick-fr.png)

Fabriquez votre propre kick gabber / hardcore, calculé par le navigateur en quelques millisecondes. En mode **Simple**, 12 potentiomètres :

- **Presets** : Rotterdam, Mainstream, Uptempo, Raw, Terror, Industrial, Early, Frenchcore, 909, Grande salle, Doef, 909 écrêtée (boutons ; les trois derniers dans le style des soirées de Rotterdam du milieu des années 90 : une 909 poussée dans la distorsion, à longue queue qui gronde, accordée sur la#1, ré#2 et fa2), aussi dans un menu par catégorie (Gabber, Hardcore, Mainstream / uptempo) avec vos propres kicks. Tourner un potentiomètre rend le son personnalisé ; tapez un nom, choisissez une catégorie et **Garder** pour garder le vôtre (★ dans le menu) ; le menu **⋯** le renomme, le duplique, l'exporte ou le supprime (voir [Fichiers](fichiers.md)).
- **Sens** (à côté de Simple / Expert) : **Normal**, **Inversé** (tout le kick à l'envers : il monte et finit sur l'attaque) ou **Queue inversée** (le reverse kick du hardstyle : la queue à l'envers qui monte jusqu'à l'impact du kick, à poser sur le contretemps). Le sens est enregistré avec le kick (vos kicks ★, les mélodies de kick).
- **Queue** : **Note** (accordée avec les banques), **Punch** et **Chute** (de combien la hauteur part haut et à quelle vitesse elle tombe), **Plongée** (de combien elle continue de descendre), **Longueur**, **Zaag** (scie pour la queue brute et bourdonnante des kicks uptempo).
- **Distorsion** : **Drive** et **Forme** (les 5 formes de la 909), puis **Formant** et **Mordant**, qui font « parler » la queue.
- **Attaque** : **Clic** (bruit) et **Attaque** (couche courte et percutante).
- **Écoute auto** joue le kick à chaque potentiomètre relâché ; la forme d'onde et la longueur s'affichent.
- **Envoyer vers…** le met sur le pad de votre choix (la grille des pads, banque au choix), **→ Bibliothèque** l'ajoute à la catégorie **Kicks** de la bibliothèque (à glisser sur la timeline ; clic droit dessus pour le charger ailleurs ou le retirer), **⤓ WAV** le télécharge. Vos kicks déclenchent le sidechain comme les autres. Un kick envoyé garde ses réglages : **Modifier dans : Designer de kick…** (clic droit dessus) rouvre le designer avec eux (voir [Modifier un son fait par un outil](timeline.md#modifier-un-son-fait-par-un-outil)).

### Mode expert : clic, corps et queue

[![Designer de kick en mode expert : les trois couches et la forme d'onde de chaque couche](../screenshots/kick-expert-fr.png)](../screenshots/kick-expert-fr.png)

Le bouton **Expert** remplace les 12 potentiomètres par les trois couches du kick, réglées à part. La forme d'onde montre chaque couche dans sa couleur. **Solo** sur une couche la fait écouter seule (**Écouter** et l'écoute auto) ; un deuxième clic revient au kick entier. Rien n'est perdu en passant d'un mode à l'autre : les 12 potentiomètres du mode simple sont aussi dans les couches, et les réglages propres au mode expert ont une valeur neutre (un kick fait en mode simple sonne pareil).

- **Clic** : **Clic** (niveau du bruit), **Timbre** (plus haut = plus fin, plus sec), **Durée** ; **Attaque** (le blip qui tombe très vite) et sa **Hauteur**.
- **Corps** : un sinus propre qui plonge jusqu'à une octave sous la note de la queue, le « punch » qu'on ajoute sous une queue très saturée. **Corps** (niveau, coupé dans les kicks d'usine), **Hauteur** de départ, **Chute**, **Durée**, **Drive**.
- **Queue** : **Queue** (niveau), les réglages de queue et de distorsion du mode simple, et :
  - **Séparation**, **Drive haut**, **Forme haut** : la saturation en deux bandes. Sous **Séparation** (60 à 900 Hz), le grave de la queue garde **Drive** et **Forme** ; au-dessus, le haut a sa quantité et sa forme : un corps *lampe* sous un grain *replié*, par exemple. **—** (tout à gauche) = une seule saturation pour toute la queue, comme avant ;
  - **Deboom** : retire le grave de la queue sous la fréquence choisie, pour laisser la place à la basse ou à un sub à part ;
  - **Peigne**, **Hauteur peigne**, **Réinjection peigne** : un filtre en peigne sur la queue (un délai court réinjecté en lui-même) qui la fait sonner comme du métal. **Peigne** est son dosage (**—** tout à gauche = coupé, la queue inchangée), **Hauteur peigne** sa hauteur à partir de la note de la queue (−12 à +24 demi-tons), **Réinjection peigne** la durée de sa résonance (−95 à +95 %, en négatif le son devient creux) ;
  - **Départ queue** : la queue entre en fondu, le clic et le corps font seuls l'attaque.

### Note de la queue et mélodie de kick

La note de la queue s'affiche au-dessus des potentiomètres (par exemple « Queue : fa2 (87 Hz) »).

- **Accorder sur la tonalité** accorde la queue sur la tonalité du morceau : la fondamentale du premier accord du **Générateur**, au plus près de la note actuelle.
- **Mélodie de kick** pose sur la timeline un bloc de notes joué par ce kick, un kick par temps, et l'ouvre dans le **piano roll**. Chaque note accorde la queue : changez les notes pour faire chanter le kick, comme en frenchcore ou en uptempo. S'il y a une suite d'accords dans le Générateur, la mélodie suit la fondamentale de chaque accord ; sinon elle reste sur la note de la queue.
  - Chaque kick coupe le précédent, et une note courte donne une queue courte.
  - Le bloc suit le designer : chaque réglage que vous changez dans le designer s'entend aussitôt dans la mélodie. Dans la liste des sons du piano roll, **Kick du designer (actuel)** transforme aussi n'importe quel bloc de notes en mélodie de kick.
  - La même liste propose les **presets du designer** (Rotterdam, 909…) et **vos kicks enregistrés** (★) : le bloc garde alors ce kick, sans suivre le designer. Plusieurs mélodies peuvent ainsi jouer des kicks différents. Réenregistrer un kick met à jour les mélodies qui le jouent.
  - Les kicks de la mélodie déclenchent le sidechain.

---

← [Timeline, bibliothèque et piano roll](timeline.md) · [Sommaire](README.md) · [Générateur : accords et mélodie](generateur.md) →
