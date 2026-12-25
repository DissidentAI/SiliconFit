# SiliconFit en français

[Ouvrir le simulateur](https://dissidentai.github.io/SiliconFit/) · [Télécharger](https://github.com/DissidentAI/SiliconFit/releases) · [Méthode](engine.md)

## Choisir un modèle

1. Ouvrez **Réglages** pour changer de langue et de thème. Sur le site, la configuration est simulée. Choisissez **Modifier** pour saisir votre matériel ou importez le rapport JSON privé de Desktop. Le lanceur local détecte automatiquement les composants visibles.
2. Sélectionnez votre usage dans le menu des recommandations. Ouvrez une ligne pour consulter les estimations, les raisons du classement et la licence. Les cases permettent de comparer les modèles ou les variantes d’un même modèle.
3. Si la mémoire est insuffisante, essayez un contexte plus court ou une quantification plus légère. Les valeurs de débit demandent une hypothèse de bande passante ou une calibration admissible. Une information inconnue apparaît sous forme de tiret ou de mention explicite.

Le simulateur permet aussi de saisir la puissance **du système en charge** et votre prix d’achat. Réglez le tarif en €/kWh et le volume mensuel. Ces hypothèses servent à estimer le coût de génération. Un capteur NVIDIA mesure uniquement la carte graphique. Ne confondez pas ces périmètres.

## Vérifier les mesures

Les [résultats sur smartphone](https://dissidentai.github.io/SiliconFit/#leaderboard/mobile) distinguent six protocoles. Le moteur demandé peut déléguer une partie du calcul au CPU. Les neuf mesures iOS proviennent du même modèle d’iPhone. Les [sources et limites](mobile-results.md) restent attachées à l’export JSON.

Dans le [registre CUDA](https://dissidentai.github.io/SiliconFit/#leaderboard/cuda), choisissez un modèle et ouvrez une configuration. Lorsqu’il existe trois mesures, le curseur estime le débit à partir des deux extrémités. La mesure intermédiaire à 4 096 tokens sert uniquement à vérifier l’erreur. Sur 93 configurations de modèles d’au moins 20 milliards de paramètres, l’erreur absolue moyenne en pourcentage atteint 2,80 %. Ce résultat [dépend du protocole](../research/gpu/README.md) et ne prédit pas les performances d’un autre appareil. Un tiret indique une mesure absente.

## Tester un téléphone

Dans [Benchmark](https://dissidentai.github.io/SiliconFit/#benchmark), sélectionnez CPU ou WebGPU. Le bouton lance une chauffe et trois essais. Le téléchargement de 1,19 Mo depuis Hugging Face est facultatif si vous sélectionnez le fichier local exact. Les 16 tokens de chaque essai sont vérifiés. Un adaptateur de secours ne confirme pas une exécution matérielle. Les résultats de ce [petit modèle](browser-bench.md) restent dans l’onglet et ne servent pas à prédire le débit des grands modèles.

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

## Bases hors ligne de la version candidate

- Dans [Smartphones](https://dissidentai.github.io/SiliconFit/#phones), choisissez la variante exacte et vérifiez la RAM. Le modèle de démonstration sert à examiner le budget avant de calculer vos recommandations. La simulation ne lance aucune inférence mobile.
- Le [simulateur](https://dissidentai.github.io/SiliconFit/#lab) donne accès aux CPU, GPU, puces mobiles, portables et tablettes. Une fiche non vérifiée nécessite un contrôle auprès du fabricant.
- La [base des modèles](https://dissidentai.github.io/SiliconFit/#library) distingue les métadonnées des 369 variantes dont les fichiers et dimensions sont vérifiés. Le bouton **Vérifier** ouvre un calcul pour la configuration active.
- Le [registre de mesures](https://dissidentai.github.io/SiliconFit/#leaderboard) sépare essais du projet, étude externe et communauté. Dépliez une ligne pour lire la configuration disponible. Un tiret correspond à une valeur inconnue. Le téléchargement JSON tient compte des filtres.
- [SiliconFit.sqlite](database.md) se reconstruit avec `npm run database`. Les données matérielles adaptées de [TechAPI](https://github.com/GetTechAPI/TechAPI) restent sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). L’étude adaptée de [Khadim Hussain](https://huggingface.co/datasets/khadim-hussain/llama-bench-consumer-gpus) relève de [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Le site propose aussi [la dernière base SQLite](https://dissidentai.github.io/SiliconFit/data/SiliconFit.sqlite) et [son empreinte](https://dissidentai.github.io/SiliconFit/data/SHA256SUMS). Les **Groupes GPU** utilisent une médiane par contributeur puis par groupe. Les 49 groupes couvrent 202 rapports publiés pour 19 accélérateurs. Les versions du moteur diffèrent et ces résumés restent hors classement et hors calibration. Les crédits et limites figurent dans [la méthode](records.md#accelerator-groups).

## Mesures et précision

Dans **Essais SiliconFit**, cherchez `single` ou `paired` pour examiner les [deux essais de calibration](../research/transfer/README.md). La première méthode a surestimé les six débits du modèle miniature. Lors du second essai, sur six nouvelles mesures, une droite ajustée à deux temps par token donne 3,9 % d’erreur absolue moyenne relative, contre 29,2 % pour le moteur publié sur ces mêmes cas. La taille de l’échantillon et les caractéristiques de Stories260K limitent la portée de ce résultat. Cette méthode reste expérimentale et isolée. Les essais ne rejoignent jamais votre historique privé.

Le bouton **Filtres** distingue notamment l’architecture, la version publiée, le nombre de processeurs logiques et les threads réellement utilisés. La base sur le site évolue avec les mesures validées. Le fichier joint à chaque version conserve les données disponibles au moment de sa compilation.

Les [cinq tests des exécutables publiés](rc-validation.md) portent sur un très petit modèle. Le registre web contient 52 séries SiliconFit avec 250 générations chronométrées et 219 mesures externes distinctes. Le filtre **Version publiée** isole les exécutables testés. Une mention **Forte dispersion** signale un écart absolu médian supérieur à 15 % du débit médian. La RC3 contient les 46 séries disponibles à sa compilation. Le site et son fichier SQLite intègrent les cinq séries ultérieures et le test Metal. Le site affiche aussi les tests de transfert.

## Comparaisons sur le même appareil

Ouvrez une mesure Android Vulkan ou OpenCL de la série aléatoire. Le rapport indique le débit CPU mesuré dans la même session à nombre de threads et quantification identiques. Un rapport inférieur à 1 indique que le réglage demandé a été plus lent. Seules 19 des 54 comparaisons de cette [analyse complémentaire](../research/gpu/transfer.md) favorisent la demande GPU.

Les profils CUDA admissibles affichent aussi un test de transfert entre modèles. Il masque tous les débits des grands modèles sur la carte étudiée et utilise deux mesures Qwen ainsi que les résultats du même grand modèle sur au moins trois autres cartes. La couverture est de 44 configurations sur 62, de 20 à 35 milliards de paramètres environ. Cette analyse reste séparée des recommandations.

Dans [Essais SiliconFit](https://dissidentai.github.io/SiliconFit/#leaderboard/siliconfit), filtrez le moteur de calcul sur **Metal**. Les [cinq essais de génération](../research/gpu/metal.json) donnent une médiane de 102,75 tokens/s sur Stories260K. Le test a vérifié le transfert des six couches et les tampons Metal sur macOS hébergé. La puce physique reste inconnue. Ces mesures ne prédisent pas la vitesse d’un grand modèle.
