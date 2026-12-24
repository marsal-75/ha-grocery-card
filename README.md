# Grocery HA Card

![Grocery HA Card](assets/grocery-ha-card.svg)

Due custom card per Home Assistant per gestire una lista della spesa e un catalogo prodotti condiviso.

- **Grocery List Card** (`custom:grocery-card`): aggiunta rapida, suggerimenti dal catalogo, spunta degli articoli acquistati e raggruppamento per categoria.
- **Grocery Catalog Card** (`custom:grocery-catalog-card`): gestione del catalogo, assegnazione e riordino delle categorie, rinomina ed eliminazione dei prodotti.

Le due card sono contenute nello stesso file JavaScript: installandolo vengono registrate entrambe.

## Funzionalità

### Lista della spesa
- Legge e aggiorna una To-do list di Home Assistant.
- Aggiunge nuovi prodotti e li inserisce automaticamente nel catalogo, se non sono già presenti.
- Suggerisce prodotti del catalogo mentre si digita (massimo 6 suggerimenti).
- Permette di contrassegnare gli articoli come acquistati e di eliminare in blocco quelli completati.
- Può mostrare gli articoli raggruppati per categoria.
- Include un collegamento alla vista del catalogo.

### Catalogo prodotti
- Usa una seconda To-do list come archivio condiviso dei prodotti.
- Permette di assegnare una categoria, rinominare un prodotto e rimuoverlo.
- Consente di comprimere/espandere le categorie e di modificarne l'ordine.
- I prodotti senza categoria vengono inseriti in **Da classificare**.

## Requisiti

- Home Assistant con l'integrazione **To-do list** e le azioni `todo.add_item`, `todo.update_item`, `todo.remove_item`.
- Una To-do list per la spesa e una per il catalogo prodotti.
- Un helper `input_text.lista_spesa_category_order` per memorizzare l'ordine delle categorie. La card usa questo entity ID per entrambe le viste.

Esempi di entità predefinite:

| Scopo | Entity ID |
|---|---|
| Lista della spesa | `todo.lista_spesa` |
| Catalogo prodotti | `todo.catalogo_prodotti` |
| Ordine categorie | `input_text.lista_spesa_category_order` |

Le entità della lista e del catalogo possono essere personalizzate nella configurazione YAML. L'helper per l'ordine categorie, invece, è attualmente fissato nel codice.

## Installazione con HACS

1. Apri **HACS**.
2. Apri il menu in alto a destra e scegli **Repository personalizzati**.
3. Inserisci `https://github.com/marsal-75/ha-grocery-card`.
4. Seleziona la categoria **Dashboard** (nelle versioni precedenti può essere chiamata **Lovelace** o **Plugin**) e premi **Aggiungi**.
5. Cerca **Grocery HA Card**, apri il repository e seleziona **Scarica**.
6. Ricarica la pagina di Home Assistant.

HACS registra automaticamente la risorsa della card nei dashboard gestiti dall'interfaccia. Se gestisci manualmente le risorse YAML, aggiungi:

```yaml
url: /hacsfiles/ha-grocery-card/grocery-card.js
type: module
```

## Configurazione

### Card lista della spesa

Aggiungi una scheda manuale e usa:

```yaml
type: custom:grocery-card
entity: todo.lista_spesa
catalog_entity: todo.catalogo_prodotti
catalog_path: /lovelace-mobile/catalogo
title: Lista della spesa
accent: "#6ca049"
```

### Card catalogo prodotti

Nella vista dedicata al catalogo:

```yaml
type: custom:grocery-catalog-card
entity: todo.catalogo_prodotti
title: Catalogo prodotti
accent: "#6ca049"
```

### Opzioni

| Opzione | Card | Default | Descrizione |
|---|---|---|---|
| `entity` | entrambe | `todo.lista_spesa` / `todo.catalogo_prodotti` | Entity ID della To-do list utilizzata |
| `catalog_entity` | lista | `todo.catalogo_prodotti` | Entity ID del catalogo consultato per i suggerimenti |
| `catalog_path` | lista | `/lovelace-mobile/catalogo` | Percorso aperto dal comando “Gestisci catalogo”. Il valore predefinito è un esempio e va personalizzato in base alla propria dashboard. |
| `title` | entrambe | titolo predefinito | Titolo visualizzato |
| `accent` | entrambe | `#6ca049` | Colore di accento in formato CSS |

### Helper per l'ordine delle categorie

La card legge e aggiorna `input_text.lista_spesa_category_order`. Il suo stato contiene gli indici delle categorie separati da virgole. Se l'helper è vuoto o contiene un ordine precedente, la card aggiunge automaticamente le categorie mancanti in coda.

## Blueprint: notifica nuovi prodotti

Il repository include un Blueprint Home Assistant facoltativo che raggruppa i prodotti aggiunti alla lista e invia una sola notifica dopo un intervallo dall'ultimo inserimento. Funziona per gli inserimenti provenienti dalla card, da Alexa o da altre integrazioni che aggiungono elementi alla stessa To-do list.

**[Importa il Blueprint direttamente in Home Assistant](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fmarsal-75%2Fha-grocery-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fgrocery_card%2Fnotify_new_products.yaml)** oppure apri il file [Notifica nuovi prodotti](blueprints/automation/grocery_card/notify_new_products.yaml) e copia il contenuto nella cartella `config/blueprints/automation/grocery_card/`.

### Helper necessario

Prima di creare l'automazione, crea un helper di tipo **Testo** da **Impostazioni → Dispositivi e servizi → Helper**. Dagli un nome come “Spesa - Nuovi prodotti”, con Entity ID ad esempio `input_text.spesa_nuovi_prodotti`. Imposta la lunghezza massima a **255** caratteri.

### Creazione dell'automazione

1. Apri **Impostazioni → Automazioni e scene → Blueprint** e importa il Blueprint.
2. Crea una nuova automazione basata su **Grocery HA Card - Notifica nuovi prodotti**.
3. Seleziona la To-do list della spesa e l'helper appena creato.
4. Imposta il ritardo (30 secondi per default), il titolo e il percorso da aprire dalla notifica.
5. Nel campo **Azione di notifica**, scegli il servizio notify che vuoi utilizzare.

L'azione di notifica può usare queste tre variabili:

- `{{ notification_title }}`: titolo configurato nel Blueprint.
- `{{ notification_message }}`: testo generato con uno o più prodotti.
- `{{ notification_click_action }}`: percorso configurato per il tocco sulla notifica.

Esempio di azione da configurare, adattando il servizio `notify.famiglia` al proprio:

```yaml
- action: notify.famiglia
  data:
    title: "{{ notification_title }}"
    message: "{{ notification_message }}"
    data:
      clickAction: "{{ notification_click_action }}"
      channel: info
      importance: high
```

Il Blueprint accumula gli UID degli articoli, attende il tempo configurato dall'ultimo inserimento e notifica solo quelli ancora presenti nella lista con stato **Da fare**. L'helper viene svuotato al termine dell'elaborazione.

## Note

- Il raggruppamento per categoria della lista viene salvato nel browser del dispositivo; l'elenco prodotti e le categorie sono invece memorizzati nelle To-do list di Home Assistant.
- La categoria di un prodotto è salvata nella descrizione della To-do list nel formato `categoria: Nome categoria`.
- Le categorie iniziali sono definite nel file JavaScript e qualsiasi altra eventuale categoria va aggiunta sempre prima di **Da classificare**.
- /lovelace-mobile/catalogo è un percorso di esempio. Sostituiscilo con il percorso effettivo della tua dashboard e della vista Catalogo in Home Assistant.

## Segnalazioni

Per bug o richieste di funzionalità, apri una [Issue](https://github.com/marsal-75/ha-grocery-card/issues).

## Licenza

Distribuito con licenza MIT. Vedi [LICENSE](LICENSE).
