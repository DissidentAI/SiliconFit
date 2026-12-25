# SiliconFit en français

[Ouvrir le simulateur](https://dissidentai.github.io/SiliconFit/) · [Télécharger](https://github.com/DissidentAI/SiliconFit/releases) · [Méthode](engine.md)

## Choisir un modèle

1. Ouvrez **Réglages** pour changer de langue et de thème. Sur le site, la configuration est simulée. Choisissez **Modifier** pour saisir votre matériel ou importez le rapport JSON privé de Desktop. Le lanceur local détecte automatiquement les composants visibles.
2. Sélectionnez votre usage dans le menu des recommandations. Ouvrez une ligne pour consulter les estimations, les raisons du classement et la licence. Les cases permettent de comparer les modèles ou les variantes d’un même modèle.
3. Si la mémoire est insuffisante, essayez un contexte plus court ou une quantification plus légère. Les valeurs de débit demandent une hypothèse de bande passante ou une calibration admissible. Une information inconnue apparaît sous forme de tiret ou de mention explicite.

Le simulateur permet aussi de saisir la puissance **du système en charge** et votre prix d’achat. Réglez le tarif en €/kWh et le volume mensuel. Ces hypothèses servent à estimer le coût de génération. Un capteur NVIDIA mesure uniquement la carte graphique. Ne confondez pas ces périmètres.

## Lancer Desktop

Choisissez le fichier adapté à votre système dans les versions publiées. Comparez son empreinte SHA-256 à celle du manifeste. Les versions Windows ne sont pas signées et les versions macOS ne sont pas notariées. Ne désactivez aucune protection. En cas de blocage, utilisez les sources avec Node.js 22.13 ou supérieur.

```sh
git clone https://github.com/DissidentAI/SiliconFit.git
cd SiliconFit
npm ci
npm run build
npm run desktop
```

L’application s’ouvre dans votre navigateur par défaut à une adresse locale temporaire. Gardez le processus ouvert, puis arrêtez-le avec Ctrl+C. Installez et démarrez [Ollama](https://ollama.com/download) avant de télécharger un modèle. Consultez la licence et la taille, puis confirmez le téléchargement. Un échec de vérification doit être examiné avant utilisation.

Dans **Mes modèles**, choisissez un modèle local pour discuter. **Benchmark** effectue une chauffe puis un ou plusieurs essais. Arrêtez le test avec **Annuler**. Le débit médian est accompagné de la médiane des écarts absolus, ou MAD. Une répétition unique ne renseigne pas sur la stabilité.

## Données et limites

La détection, les calculs, les conversations et les mesures restent locaux. Le téléchargement des modèles contacte le registre via Ollama. Les 100 derniers résultats techniques sont conservés dans le dossier personnel, sous `.siliconfit/measurements-v1.json`. Aucun export n'est envoyé automatiquement. Ne publiez jamais un rapport matériel brut. Seul le fichier de contribution filtré, vérifié par vos soins et conforme au protocole peut être proposé sous CC0.

Cette bêta privilégie les modèles de langage. Les estimations comportent une incertitude importante. La calibration automatique reste expérimentale et limitée aux mesures Ollama dont le placement CPU est vérifié. Le [pilote externe](../research/engine-evaluation.md) montre que l’erreur peut augmenter. Les résultats d’un modèle minuscule ne permettent aucune extrapolation aux grands modèles.

## Simulateur dans un seul fichier

Après la compilation, lancez `node scripts/offline.mjs`. Copiez ensuite `build/SiliconFit-offline.html` sur un ordinateur déconnecté et ouvrez-le dans votre navigateur. Les polices, illustrations et données du catalogue sont intégrées. Le lanceur local est nécessaire pour la détection native et l’inférence.


## Bêta 0.2

La page [Benchmark](https://dissidentai.github.io/SiliconFit/#benchmark) donne accès aux 33 mesures CPU du projet. Les séries d’essai restent séparées du classement communautaire. Le [rapport de validation](beta-validation.md) explique comment reproduire les mesures. La portée de ces essais est limitée à une machine virtuelle pour Ollama et aux machines de compilation pour llama.cpp.

Dans le simulateur, indiquez la capacité réservée pour le calcul mémoire et l’occupation moyenne du cache pour le débit. Sans valeur explicite, l’occupation vaut la moitié du contexte. Par exemple, `siliconfit simulate --context 8192 --occupied 512` réserve 8 192 tokens et estime le débit avec 512 tokens en cache.

L’historique indique si les versions, les options, le contexte effectif et la dispersion permettent une calibration. Vérifiez un test avec `siliconfit history --threads 1 --json` s’il a été mesuré avec un thread. Les résultats trop variables restent visibles. Le recalcul utilise exclusivement les séries antérieures retenues et l’occupation observée lors de la mesure étudiée.

Les estimations GPU restent indicatives. Dans une [analyse externe](../research/engine-evaluation.md) sur un modèle unique, l’erreur moyenne du milieu des fourchettes varie de 17 à 49 % selon les groupes de plusieurs références. La surestimation est particulièrement marquée sous ROCm.

## Navigateur et smartphone

Cliquez sur **Détecter**, puis **Analyser localement**. Les informations restent dans l’onglet. Le navigateur peut masquer le GPU et arrondir la RAM. Vérifiez le système et renseignez la mémoire réelle dans le simulateur. Les processeurs logiques disponibles ne renseignent pas le nombre de cœurs physiques. Pour Android ou iOS, la limite de RAM de l’application borne le budget après réservation système. Les modèles trop lourds sont écartés. Le débit et la compatibilité du moteur mobile restent inconnus.
