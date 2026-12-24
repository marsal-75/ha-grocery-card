const GROCERY_CATEGORIES = [
  "Frutta e Verdura",
  "Patatine fritte",
  "Prodotti da forno",
  "Succhi di frutta",
  "Superalcolici",
  "Spezie",
  "Pesce fresco",
  "Vini",
  "Carne fresca",
  "Cibi confez. freschi",
  "Salumi",
  "Birre e Bevande",
  "Olio e Aceto",
  "Tonno, Sale e Scatolame",
  "Riso e Pasta",
  "Legumi",
  "Farine e Uova",
  "Pomodoro e Sughi",
  "Latte e Zucchero",
  "Igiene Personale",
  "Sott'olio e Salse",
  "Carta igienica e Scottex",
  "Biscotti e Merendine",
  "Cereali, Marmellata e Nutella",
  "Thè e Caffè",
  "Pasta fresca",
  "Formaggi e Latticini",
  "Dolciumi freschi",
  "Detersivi bucato",
  "Pulizia casa",
  "Acque",
  "Contenitori e Sacchetti alim.",
  "Animali",
  "Alimenti surgelati pronti",
  "Pesce surgelato",
  "Verdure surgelate",
  "Gelati e Dolci surg.",
  "Medicazioni e Utilità",
  "Alla Cassa",
	"Extra",
  "Da classificare"
];

const GROCERY_ORDER_ENTITY = "input_text.lista_spesa_category_order";


/* =========================================================
   GROCERY HA CARD - LISTA DELLA SPESA
   ========================================================= */

class GroceryCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.items = [];
    this.catalogItems = [];
    this.loading = false;
    this.error = "";
    this.menuOpen = false;
    this.busy = false;
    this.query = "";

    this.groupByCategory =
      localStorage.getItem("grocery_group_by_category") === "true";

    this._loaded = false;
    this._hass = null;
    this._loadPromise = null;
    this._orderState = null;
		this._listState = null;
		this._catalogState = null;
  }

  setConfig(config) {
    this.config = {
      entity: "todo.lista_spesa",
      catalog_entity: "todo.catalogo_prodotti",
			catalog_path: "/lovelace-mobile/catalogo",
      title: "Lista della spesa",
      accent: "#6ca049",
      ...config
    };

    this.render();
  }


	set hass(hass) {
		const oldOrder = this._orderState;
		const oldListState = this._listState;
		const oldCatalogState = this._catalogState;

		this._hass = hass;

		this._orderState =
			hass.states?.[GROCERY_ORDER_ENTITY]?.state || null;

		this._listState =
			hass.states?.[this.config?.entity] || null;

		this._catalogState =
			hass.states?.[this.config?.catalog_entity] || null;

		if (!this._loaded && this.config) {
			this._loaded = true;
			this.loadAll();
			return;
		}

		if (oldListState !== this._listState && this.config) {
			this.loadItems();
		}

		if (oldCatalogState !== this._catalogState && this.config) {
			this.loadCatalog();
		}

		if (oldOrder !== this._orderState && this.config) {
			this.render();
		}
	}


  getCardSize() {
    return 5;
  }

  key(name) {
    return String(name || "").trim().toLowerCase();
  }

  getOrderedCategories() {
    const value = this._hass?.states?.[GROCERY_ORDER_ENTITY]?.state;

    const parsed = String(value || "")
      .split(",")
      .map(Number)
      .filter(n =>
        Number.isInteger(n) &&
        n >= 0 &&
        n < GROCERY_CATEGORIES.length
      );

    const indexes = [...new Set(parsed)];

    for (let i = 0; i < GROCERY_CATEGORIES.length; i++) {
      if (!indexes.includes(i)) {
        indexes.push(i);
      }
    }

    return indexes.map(i => GROCERY_CATEGORIES[i]);
  }

  async loadAll() {
    if (this._loadPromise) return this._loadPromise;

    this._loadPromise = Promise.all([
      this.loadItems(),
      this.loadCatalog()
    ]);

    try {
      await this._loadPromise;
    } finally {
      this._loadPromise = null;
    }
  }

	async loadItems() {
		if (!this._hass || this.loading) return;

		this.loading = true;
		this.render();

		try {
			const result = await this._hass.callWS({
				type: "todo/item/list",
				entity_id: this.config.entity
			});

			this.items = result.items || result || [];
			this.error = "";

		} catch (e) {
			console.error("Grocery Card:", e);
			this.error = "Errore durante il caricamento della lista";

		} finally {
			this.loading = false;
			this.render();
		}
	}

  async loadCatalog() {
    if (!this._hass) return;

    try {
      const result = await this._hass.callWS({
        type: "todo/item/list",
        entity_id: this.config.catalog_entity
      });

      this.catalogItems = result.items || result || [];
    } catch (e) {
      console.error("Local To-do Catalog:", e);
      this.catalogItems = [];
    }

    this.render();
  }

  async addToCatalog(name) {
    const normalized = String(name || "").trim();
    if (!normalized) return;

    const exists = this.catalogItems.some(
      item => this.key(item.summary) === this.key(normalized)
    );

    if (exists) return;

    try {
      await this._hass.callService("todo", "add_item", {
        entity_id: this.config.catalog_entity,
        item: normalized,
        description: "categoria: Da classificare"
      });

      this.catalogItems.push({
        summary: normalized,
        status: "needs_action",
        description: "categoria: Da classificare"
      });

    } catch (e) {
      console.error("Local To-do Catalog Add:", e);
    }
  }

  async addProduct(name) {
    const value = String(name || "").trim();
    if (!value || this.busy) return;

    const key = this.key(value);

    if (this.items.some(item => this.key(item.summary) === key)) {
      this.query = "";
      this.render();
      return;
    }

    this.busy = true;
    this.error = "";
    this.query = "";
    this.render();

    try {
      await this._hass.callService("todo", "add_item", {
        entity_id: this.config.entity,
        item: value
      });

      this.items.push({
        summary: value,
        status: "needs_action"
      });

      this.render();

      await this.addToCatalog(value);

    } catch (e) {
      console.error("Grocery Add:", e);
      this.error = "Errore durante l'aggiunta dell'articolo";
    } finally {
      this.busy = false;
      this.render();
    }
  }

	async toggleItem(item) {
		if (this.busy) return;

		const newStatus =
			item.status === "completed"
				? "needs_action"
				: "completed";

		this.busy = true;
		this.error = "";

		this.render();

		try {
			await this._hass.callService("todo", "update_item", {
				entity_id: this.config.entity,
				item: item.summary,
				status: newStatus
			});

			item.status = newStatus;

		} catch (e) {
			console.error("Grocery Toggle:", e);
			this.error = "Errore durante l'aggiornamento dell'articolo";
		} finally {
			this.busy = false;
			this.render();
		}
	}

  async clearCompleted() {
    const completed = this.items.filter(
      item => item.status === "completed"
    );

    if (!completed.length || this.busy) return;

    if (!confirm(
      `Eliminare ${completed.length} articoli acquistati?`
    )) return;

    const toDelete = [...completed];

    const deletedKeys = new Set(
      toDelete.map(item => this.key(item.summary))
    );

    this.items = this.items.filter(
      item => !deletedKeys.has(this.key(item.summary))
    );

    this.busy = true;
    this.menuOpen = false;
    this.error = "";

    this.render();

    const failed = [];

    for (const item of toDelete) {
      try {
        await this._hass.callService("todo", "remove_item", {
          entity_id: this.config.entity,
          item: item.summary
        });

      } catch (e) {
        console.error("Grocery Clear:", e);
        failed.push(item);
      }
    }

    if (failed.length) {
      this.items.push(...failed);

      this.error =
        `Non è stato possibile eliminare ${failed.length} articoli`;
    }

    this.busy = false;
    this.render();
  }

  selectSuggestion(name) {
    this.query = name;

    const input = this.shadowRoot.querySelector("#new-item");

    if (input) {
      input.value = name;
      input.focus();

      const position = name.length;
      input.setSelectionRange(position, position);
    }

    this.updateSuggestions();
  }

  escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  getSuggestions() {
    const query = this.key(this.query);

    if (!query) return [];

    const currentItems = new Set(
      this.items.map(item => this.key(item.summary))
    );

    return this.catalogItems
      .filter(item => {
        const name = this.key(item.summary);

        return name.includes(query)
          && name !== query
          && !currentItems.has(name);
      })
      .sort((a, b) => {
        const aName = this.key(a.summary);
        const bName = this.key(b.summary);

        const aStarts = aName.startsWith(query);
        const bStarts = bName.startsWith(query);

        if (aStarts !== bStarts) {
          return aStarts ? -1 : 1;
        }

        return aName.localeCompare(bName);
      })
      .slice(0, 6);
  }

  renderSuggestions() {
    const suggestions = this.getSuggestions();

    if (!suggestions.length) return "";

    return `
      <div class="suggestions">
        ${suggestions.map((item, index) => `
          <button
            type="button"
            class="suggestion"
            data-suggestion="${index}">
            <span class="suggestion-icon">⌕</span>
            <span>${this.escape(item.summary)}</span>
          </button>
        `).join("")}
      </div>
    `;
  }

  updateSuggestions() {
    const container = this.shadowRoot.querySelector(
      "#suggestions-container"
    );

    if (!container) return;

    container.innerHTML = this.renderSuggestions();

    container.querySelectorAll("[data-suggestion]")
      .forEach(button => {
        button.addEventListener("click", () => {
          const selected = this.getSuggestions()[
            Number(button.dataset.suggestion)
          ];

          if (selected) {
            this.selectSuggestion(selected.summary);
          }
        });
      });
  }

  getCategory(item) {
    const description = String(item?.description || "");
    const match = description.match(/categoria:\s*(.+)/i);

    return match ? match[1].trim() : "Da classificare";
  }

  toggleGrouping() {
    this.groupByCategory = !this.groupByCategory;

    localStorage.setItem(
      "grocery_group_by_category",
      String(this.groupByCategory)
    );

    this.menuOpen = false;
    this.render();
  }

	renderActiveItems(active) {
		if (!this.groupByCategory) {
			const sorted = [...active].sort((a, b) =>
				String(a.summary || "").localeCompare(
					String(b.summary || ""),
					"it",
					{ sensitivity: "base", numeric: true }
				)
			);

			return sorted.map(item => this.renderItem(item)).join("");
		}

    const groups = {};

    active.forEach(item => {
      const product = this.catalogItems.find(
        product => this.key(product.summary) === this.key(item.summary)
      );

      const category = this.getCategory(product || item);

      if (!groups[category]) groups[category] = [];
      groups[category].push(item);
    });

    const ordered = this.getOrderedCategories();

    const categories = Object.keys(groups).sort((a, b) => {
      const aIndex = ordered.indexOf(a);
      const bIndex = ordered.indexOf(b);

      if (aIndex === -1 && bIndex === -1) {
        return a.localeCompare(b, "it");
      }

      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;

      return aIndex - bIndex;
    });

    return categories.map(category => `
      <div class="section">
        <span class="section-title">${this.escape(category.toUpperCase())}</span>
        <span class="section-count">${groups[category].length}</span>
        <span class="line"></span>
      </div>

      ${groups[category].map(item => this.renderItem(item)).join("")}
    `).join("");
  }

  renderItem(item) {
    return `
      <div class="item" data-item="${this.items.indexOf(item)}">
        <span class="item-name">
          ${this.escape(item.summary)}
        </span>
      </div>
    `;
  }
  render() {
    if (!this.config) return;

    const active = this.items.filter(
      item => item.status !== "completed"
    );

    const completed = this.items.filter(
      item => item.status === "completed"
    );

    const accent = this.config.accent;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          color: var(--primary-text-color);
        }

        * {
          box-sizing: border-box;
        }

        ha-card {
          background: var(--ha-card-background,
            var(--card-background-color, #191919));
          border-radius: 18px;
          overflow: visible;
          border: 1px solid var(--divider-color);
        }

        .content {
          padding: 15px;
        }

        .header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 18px;
        }

        .basket {
          width: 44px;
          height: 44px;
          border-radius: 14px;
          background: ${accent}22;
          color: ${accent};
          display: grid;
          place-items: center;
          font-size: 24px;
        }

        .heading {
          flex: 1;
        }

        .title {
          font-size: 18px;
          font-weight: 700;
        }

        .subtitle {
          font-size: 12px;
          color: var(--secondary-text-color);
          margin-top: 0px;
        }

        .count {
          background: ${accent}22;
          color: ${accent};
          padding: 7px 11px;
          border-radius: 20px;
          font-size: 14px;
          font-weight: 700;
        }

        .menu-wrap {
          position: relative;
        }

        button {
          font: inherit;
          cursor: pointer;
          border: 0;
        }

        .menu-button {
          background: transparent;
          color: var(--secondary-text-color);
          font-size: 23px;
          padding: 5px;
        }

        .menu {
          position: absolute;
          z-index: 5;
          right: 0;
          top: 35px;
          min-width: 240px;
          background: var(--card-background-color, #252525);
          border: 1px solid var(--divider-color);
          border-radius: 12px;
          padding: 6px;
          box-shadow: 0 5px 18px #0006;
        }

        .menu button {
          width: 100%;
          text-align: left;
          padding: 6px 12px;
          background: transparent;
          color: var(--primary-text-color);
          border-radius: 8px;
          font-size: 14px;
					line-height: 1.3;
        }

        .menu button:hover {
          background: var(--secondary-background-color);
        }

        .add-wrap {
          position: relative;
          margin-bottom: 20px;
        }

        .add {
          display: flex;
          gap: 15px;
        }

        input {
          flex: 1;
          min-width: 0;
          height: 43px;
          padding: 0 13px;
          border-radius: 11px;
          border: 1px solid var(--divider-color);
          background: var(--secondary-background-color);
          color: var(--primary-text-color);
          font-size: 14px;
          outline: none;
        }

        input:focus {
          border-color: ${accent};
        }

        .suggestions {
          position: absolute;
          left: 0;
          right: 51px;
          top: calc(100% + 6px);
          z-index: 10;
          background: var(--card-background-color, #252525);
          border: 1px solid var(--divider-color);
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 6px 18px #0006;
        }

        .suggestion {
          display: flex;
          align-items: center;
          width: 100%;
          padding: 11px 13px;
          text-align: left;
          background: transparent;
          color: var(--primary-text-color);
          border-bottom: 1px solid var(--divider-color);
          font-size: 14px;
        }

        .suggestion:last-child {
          border-bottom: 0;
        }

        .suggestion:hover,
        .suggestion:focus {
          background: ${accent}22;
          outline: none;
        }

        .suggestion-icon {
          color: ${accent};
          margin-right: 10px;
        }

        .add-button {
          width: 42px;
          height: 42px;
          border-radius: 11px;
          background: ${accent};
          color: white;
          font-size: 25px;
        }

        .section {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 8px 0;
        }

        .section-title {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          color: var(--secondary-text-color);
        }

        .section-count {
          font-size: 11px;
          color: var(--secondary-text-color);
        }

        .line {
          flex: 1;
          height: 1px;
          background: var(--divider-color);
        }

        .item {
          display: flex;
          align-items: center;
          min-height: 42px;
          border-bottom: 1px solid var(--divider-color);
          cursor: pointer;
          padding: 0 2px;
        }

        .item:last-child {
          border-bottom: 0;
        }

        .item-name {
          flex: 1;
          font-size: 16px;
          line-height: 1.2;
          overflow-wrap: anywhere;
        }

        .completed-icon {
          color: ${accent};
          margin-right: 10px;
          font-size: 16px;
          font-weight: bold;
        }

        .done {
          color: var(--secondary-text-color);
          text-decoration: line-through;
          opacity: .7;
        }

        .empty {
          padding: 15px 3px;
          font-size: 13px;
          color: var(--secondary-text-color);
        }

        .error {
          color: var(--error-color);
          font-size: 12px;
          padding-top: 10px;
        }

        .footer {
          padding: 10px 18px;
          font-size: 10px;
          color: var(--secondary-text-color);
          opacity: .65;
        }
      </style>

      <ha-card>
        <div class="content">

          <div class="header">
            <div class="basket">🛒</div>

            <div class="heading">
              <div class="title">
                ${this.escape(this.config.title)}
              </div>

              <div class="subtitle">
                ${active.length} articoli da acquistare
              </div>
            </div>

            <div class="count">${active.length}</div>

            <div class="menu-wrap">
              <button class="menu-button" id="menu">⋮</button>

              ${this.menuOpen ? `
                <div class="menu">
                  <button id="clear" ${this.busy ? "disabled" : ""}>
                    ✓ &nbsp; Elimina acquistati (${completed.length})
                  </button>

                  <button id="refresh" ${this.busy ? "disabled" : ""}>
                    ↻ &nbsp; Aggiorna lista
                  </button>

                  <button id="group">
                    ${this.groupByCategory ? "✓" : "□"}
                    &nbsp; Raggruppa per categoria
                  </button>

                  <button id="catalog">
                    ⚙ &nbsp; Gestisci catalogo
                  </button>
                </div>
              ` : ""}
            </div>
          </div>

          <div class="add-wrap">
            <form class="add" id="add-form">
              <input
                id="new-item"
                placeholder="Aggiungi un articolo…"
                autocomplete="off"
                value="${this.escape(this.query)}"
                ${this.busy ? "disabled" : ""}>

              <button
                class="add-button"
                type="submit"
                ${this.busy ? "disabled" : ""}>
                +
              </button>
            </form>

            <div id="suggestions-container">
              ${this.renderSuggestions()}
            </div>
          </div>

          ${this.loading ? `
            <div class="empty">Caricamento...</div>
          ` : active.length ? `
            ${this.renderActiveItems(active)}
          ` : `
            <div class="empty">
              Nessun articolo da acquistare
            </div>
          `}

          ${completed.length ? `
            <div class="section" style="margin-top:20px">
              <span class="section-title">ACQUISTATI</span>
              <span class="section-count">${completed.length}</span>
              <span class="line"></span>
            </div>

            ${completed.map(item => `
              <div class="item"
                data-item="${this.items.indexOf(item)}">

                <span class="completed-icon">✓</span>

                <span class="item-name done">
                  ${this.escape(item.summary)}
                </span>
              </div>
            `).join("")}
          ` : ""}

          ${this.error ? `
            <div class="error">
              ${this.escape(this.error)}
            </div>
          ` : ""}

        </div>

        <div class="footer">
          Gestita da Home Assistant
        </div>
      </ha-card>
    `;

    this.shadowRoot.querySelectorAll("[data-item]")
      .forEach(el => {
        el.addEventListener("click", () => {
          const item = this.items[Number(el.dataset.item)];

          if (item) this.toggleItem(item);
        });
      });

    const input = this.shadowRoot.querySelector("#new-item");

    input?.addEventListener("input", e => {
      this.query = e.target.value;
      this.updateSuggestions();
    });

    this.shadowRoot.querySelector("#add-form")
      ?.addEventListener("submit", e => {
        e.preventDefault();

        const value = this.shadowRoot
          .querySelector("#new-item")
          ?.value.trim();

        if (value) this.addProduct(value);
      });

    this.shadowRoot.querySelector("#menu")
      ?.addEventListener("click", () => {
        this.menuOpen = !this.menuOpen;
        this.render();
      });

    this.shadowRoot.querySelector("#clear")
      ?.addEventListener("click", () => {
        this.clearCompleted();
      });

    this.shadowRoot.querySelector("#refresh")
      ?.addEventListener("click", () => {
        if (this.busy || this.loading) return;

        this.menuOpen = false;
        this.loadItems();
        this.loadCatalog();
      });

    this.shadowRoot.querySelector("#group")
      ?.addEventListener("click", () => {
        this.toggleGrouping();
      });

		this.shadowRoot.querySelector("#catalog")
			?.addEventListener("click", () => {
				window.location.href = this.config.catalog_path;
			});
  }
}
/* =========================================================
   GROCERY CATALOG CARD - GESTIONE CATALOGO
   ========================================================= */

class GroceryCatalogCard extends HTMLElement {  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.items = [];
    this.loading = false;
    this.saving = new Set();
    this.error = "";

    this._hass = null;
    this._loaded = false;
    this._orderState = null;
		this._itemsState = null;

    this.categories = [...GROCERY_CATEGORIES];

    this.categoryOrder = this.categories.map(
      (_, index) => index
    );

    this.orderSaving = false;
		this.collapsedCategories = new Set(
			this.categories.filter(category => category !== "Da classificare")
		);
  }

  setConfig(config) {
    this.config = {
      entity: "todo.catalogo_prodotti",
      title: "Catalogo prodotti",
      accent: "#6ca049",
      ...config
    };

    this.render();
  }

	set hass(hass) {
		const oldOrder = this._orderState;
		const oldItemsState = this._itemsState;

		this._hass = hass;

		this._orderState =
			hass.states?.[GROCERY_ORDER_ENTITY]?.state || null;

		this._itemsState =
			hass.states?.[this.config?.entity] || null;

		if (!this._loaded && this.config) {
			this._loaded = true;
			this.loadItems();
			return;
		}

		if (oldItemsState !== this._itemsState && this.config) {
			this.loadItems();
		}

		if (oldOrder !== this._orderState && this.config) {
			this.render();
		}
	}

  getCardSize() {
    return 10;
  }

  key(name) {
    return String(name || "").trim().toLowerCase();
  }

  escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  itemId(item) {
    return String(item.uid || item.summary);
  }

  getCategory(item) {
    const description = String(item?.description || "");
    const match = description.match(/categoria:\s*(.+)/i);

    return match ? match[1].trim() : "Da classificare";
  }

  getOrderedCategories() {
    const value = this._hass?.states?.[GROCERY_ORDER_ENTITY]?.state;

    const parsed = String(value || "")
      .split(",")
      .map(Number)
      .filter(n =>
        Number.isInteger(n) &&
        n >= 0 &&
        n < this.categories.length
      );

    const indexes = [...new Set(parsed)];

    for (let i = 0; i < this.categories.length; i++) {
      if (!indexes.includes(i)) {
        indexes.push(i);
      }
    }

    return indexes.map(i => this.categories[i]);
  }

  async loadItems() {
    if (!this._hass || this.loading) return;

    this.loading = true;
    this.render();

    try {
      const result = await this._hass.callWS({
        type: "todo/item/list",
        entity_id: this.config.entity
      });

      this.items = result.items || result || [];
      this.error = "";

    } catch (e) {
      console.error("Grocery Catalog:", e);
      this.error = "Errore durante il caricamento del catalogo";

    } finally {
      this.loading = false;
      this.render();
    }
  }

  async changeCategory(item, category) {
    const key = this.itemId(item);

    if (this.saving.has(key)) return;

    const oldCategory = this.getCategory(item);

    if (oldCategory === category) return;

    this.saving.add(key);
    this.error = "";

    this.render();

    try {
      await this._hass.callService("todo", "update_item", {
        entity_id: this.config.entity,
        item: item.summary,
        description: `categoria: ${category}`
      });

      item.description = `categoria: ${category}`;

    } catch (e) {
      console.error("Grocery Category:", e);
      this.error = `Errore durante la modifica di ${item.summary}`;

    } finally {
      this.saving.delete(key);
      this.render();
    }
  }
	
	async renameProduct(item) {
		const oldName = item.summary;

		const newName = prompt(
			"Inserisci il nuovo nome del prodotto:",
			oldName
		);

		if (newName === null) return;

		const normalized = newName.trim();

		if (!normalized || normalized === oldName) return;

		const duplicate = this.items.some(
			product =>
				product !== item &&
				this.key(product.summary) === this.key(normalized)
		);

		if (duplicate) {
			alert("Esiste già un prodotto con questo nome.");
			return;
		}

		const key = this.itemId(item);

		if (this.saving.has(key)) return;

		this.saving.add(key);
		this.error = "";
		this.render();

		try {
			await this._hass.callService("todo", "update_item", {
				entity_id: this.config.entity,
				item: oldName,
				rename: normalized
			});

			item.summary = normalized;

		} catch (e) {
			console.error("Grocery Rename:", e);
			this.error = `Errore durante la rinomina di ${oldName}`;

		} finally {
			this.saving.delete(key);
			this.render();
		}
	}	

  async removeProduct(item) {
    const key = this.itemId(item);

    if (this.saving.has(key)) return;

    if (!confirm(`Eliminare "${item.summary}" dal catalogo?`)) {
      return;
    }

    this.saving.add(key);
    this.error = "";

    this.render();

    try {
      await this._hass.callService("todo", "remove_item", {
        entity_id: this.config.entity,
        item: item.summary
      });

      this.items = this.items.filter(
        product => this.itemId(product) !== key
      );

    } catch (e) {
      console.error("Grocery Delete:", e);
      this.error = `Errore durante l'eliminazione di ${item.summary}`;

    } finally {
      this.saving.delete(key);
      this.render();
    }
  }

  async moveCategory(category, direction) {
    if (this.orderSaving) return;

    const order = this.getOrderedCategories();
    const currentIndex = order.indexOf(category);
    const newIndex = currentIndex + direction;

    if (
      currentIndex < 0 ||
      newIndex < 0 ||
      newIndex >= order.length
    ) {
      return;
    }

    const newOrder = [...order];

    [newOrder[currentIndex], newOrder[newIndex]] =
      [newOrder[newIndex], newOrder[currentIndex]];

    const indexes = newOrder.map(
      name => this.categories.indexOf(name)
    );

    this.orderSaving = true;
    this.render();

    try {
      await this._hass.callService("input_text", "set_value", {
        entity_id: GROCERY_ORDER_ENTITY,
        value: indexes.join(",")
      });

    } catch (e) {
      console.error("Grocery Category Order:", e);
      this.error = "Errore durante il salvataggio dell'ordine";

    } finally {
      this.orderSaving = false;
      this.render();
    }
  }

  toggleCategory(category) {
    if (category === "Da classificare") {
      return;
    }

    if (this.collapsedCategories.has(category)) {
      this.collapsedCategories.delete(category);
    } else {
      this.collapsedCategories.add(category);
    }

    this.render();
  }
  render() {
    if (!this.config) return;

    const accent = this.config.accent;

    const categories = [
      ...this.getOrderedCategories(),
      ...new Set(
        this.items
          .map(item => this.getCategory(item))
          .filter(category => !this.categories.includes(category))
      )
    ];

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          color: var(--primary-text-color);
        }

        * {
          box-sizing: border-box;
        }

        ha-card {
          background: var(--ha-card-background,
            var(--card-background-color, #191919));
          border-radius: 18px;
          overflow: hidden;
          border: 1px solid var(--divider-color);
        }

        .content {
          padding: 18px;
        }

        .header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 18px;
        }

        .icon {
          width: 44px;
          height: 44px;
          border-radius: 14px;
          background: ${accent}22;
          color: ${accent};
          display: grid;
          place-items: center;
          font-size: 23px;
        }

        .heading {
          flex: 1;
        }

        .title {
          font-size: 18px;
          font-weight: 700;
        }

        .subtitle {
          font-size: 12px;
          color: var(--secondary-text-color);
        }

        .section {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 17px 0 7px;
        }

        .category-toggle {
          display: flex;
          align-items: center;
          gap: 9px;
          background: transparent;
          color: var(--primary-text-color);
          padding: 0;
          border: 0;
          cursor: pointer;
          min-width: 0;
        }

        .category-arrow {
          font-size: 12px;
          color: var(--secondary-text-color);
          transition: transform .2s ease;
        }

        .category-arrow.collapsed {
          transform: rotate(-90deg);
        }

        .section-title {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          color: var(--secondary-text-color);
        }

        .section-count {
          font-size: 11px;
          color: var(--secondary-text-color);
          background: var(--secondary-background-color);
          padding: 3px 7px;
          border-radius: 10px;
        }

        .line {
          flex: 1;
          height: 1px;
          background: var(--divider-color);
        }

        .section-actions {
          display: flex;
          gap: 6px;
          margin-left: auto;
        }

        .move-button {
          width: 30px;
          height: 30px;
          border-radius: 7px;
					border: 1px solid var(--secondary-text-color);
          background: var(--secondary-background-color);
          color: var(--secondary-text-color);
          font-size: 16px;
					font-weight: 600;
          cursor: pointer;
        }

        .move-button:hover {
          background: ${accent}33;
          color: ${accent};
        }

        .move-button:disabled {
          opacity: .3;
          cursor: default;
        }

        .item {
          display: flex;
          align-items: center;
          gap: 12px;
          min-height: 52px;
          border-bottom: 1px solid var(--divider-color);
        }

        .name {
          flex: 1;
          min-width: 0;
          font-size: 14px;
          overflow-wrap: anywhere;
        }

        select {
          max-width: 58%;
          min-width: 145px;
          padding: 8px 25px 8px 9px;
          border-radius: 9px;
          border: 1px solid var(--divider-color);
          background: var(--secondary-background-color);
          color: var(--primary-text-color);
          font: inherit;
          font-size: 12px;
        }

        select:focus {
          outline: 1px solid ${accent};
        }

        select:disabled {
          opacity: .5;
        }

        .delete-button {
          width: 34px;
          height: 34px;
          flex-shrink: 0;
          border: 0;
          border-radius: 9px;
          background: transparent;
          color: var(--secondary-text-color);
          font-size: 18px;
          cursor: pointer;
        }

        .delete-button:hover {
          background: var(--error-color);
          color: white;
        }

        .delete-button:disabled {
          opacity: .4;
          cursor: default;
        }
				
				.edit-button {
					width: 34px;
					height: 34px;
					flex-shrink: 0;
					border: 0;
					border-radius: 9px;
					background: transparent;
					color: var(--secondary-text-color);
					font-size: 17px;
					cursor: pointer;
				}

				.edit-button:hover {
					background: ${accent}22;
					color: ${accent};
				}

				.edit-button:disabled {
					opacity: .4;
					cursor: default;
				}				

        .empty {
          padding: 15px 3px;
          font-size: 13px;
          color: var(--secondary-text-color);
        }

        .error {
          color: var(--error-color);
          font-size: 12px;
          padding-top: 10px;
        }

        .footer {
          padding: 10px 18px;
          font-size: 10px;
          color: var(--secondary-text-color);
          opacity: .65;
        }

        .back {
          display: inline-block;
          margin-bottom: 15px;
          color: ${accent};
          font-size: 13px;
          text-decoration: none;
        }
      </style>

      <ha-card>
        <div class="content">

          <a class="back" href="#" id="back-to-list">
            ← Torna alla lista della spesa
          </a>

          <div class="header">
            <div class="icon">📚</div>

            <div class="heading">
              <div class="title">
                ${this.escape(this.config.title)}
              </div>

              <div class="subtitle">
                ${this.items.length} prodotti nel catalogo
              </div>
            </div>
          </div>

          ${this.loading ? `
            <div class="empty">Caricamento catalogo...</div>
          ` : this.items.length ? `

            ${categories.map(category => {
              const products = this.items.filter(
                item => this.getCategory(item) === category
              );

              if (!products.length) return "";

              const categoryIndex =
                this.getOrderedCategories().indexOf(category);

              const isKnown =
                this.categories.includes(category);

              const isCollapsed =
                category !== "Da classificare" &&
                this.collapsedCategories.has(category);

              return `
                <div class="section">

                  <button
                    class="category-toggle"
                    data-toggle-category="${this.escape(category)}">

                    <span class="category-arrow ${isCollapsed ? "collapsed" : ""}">
                      ▼
                    </span>

                    <span class="section-title">
                      ${this.escape(category.toUpperCase())}
                    </span>

                    <span class="section-count">
                      ${products.length}
                    </span>

                  </button>

                  <span class="line"></span>

                  ${isKnown ? `
                    <div class="section-actions">

                      <button
                        class="move-button"
                        data-move-category="${this.escape(category)}"
                        data-direction="-1"
                        title="Sposta in alto"
                        ${this.orderSaving || categoryIndex === 0
                          ? "disabled" : ""}>
                        ↑
                      </button>

                      <button
                        class="move-button"
                        data-move-category="${this.escape(category)}"
                        data-direction="1"
                        title="Sposta in basso"
                        ${this.orderSaving ||
                          categoryIndex === this.categories.length - 1
                          ? "disabled" : ""}>
                        ↓
                      </button>

                    </div>
                  ` : ""}

                </div>

                ${!isCollapsed ? `
                  ${products.map(item => {
                    const key = this.itemId(item);

                    return `
                      <div class="item">

                        <span class="name">
                          ${this.escape(item.summary)}
                        </span>

                        <select
                          data-key="${this.escape(key)}"
                          ${this.saving.has(key) ? "disabled" : ""}>

                          ${categories.map(option => `
                            <option
                              value="${this.escape(option)}"
                              ${this.getCategory(item) === option
                                ? "selected" : ""}>
                              ${this.escape(option)}
                            </option>
                          `).join("")}

                        </select>

                        <button
                          type="button"
                          class="edit-button"
                          data-edit="${this.escape(key)}"
                          title="Rinomina prodotto"
                          ${this.saving.has(key) ? "disabled" : ""}>
                          ✎
                        </button>

                        <button
                          type="button"
                          class="delete-button"
                          data-delete="${this.escape(key)}"
                          title="Elimina prodotto"
                          ${this.saving.has(key) ? "disabled" : ""}>
                          🗑
                        </button>

                      </div>
                    `;
                  }).join("")}
                ` : ""}
              `;
            }).join("")}

          ` : `
            <div class="empty">Il catalogo è vuoto</div>
          `}

          ${this.error ? `
            <div class="error">${this.escape(this.error)}</div>
          ` : ""}

        </div>

        <div class="footer">
          Catalogo condiviso tra tutti i dispositivi
        </div>

      </ha-card>
    `;
		
		this.shadowRoot.querySelector("#back-to-list")
			?.addEventListener("click", e => {
				e.preventDefault();
				window.history.back();
			});		

    this.shadowRoot.querySelectorAll("select[data-key]")
      .forEach(select => {
        select.addEventListener("change", () => {
          const item = this.items.find(
            product => this.itemId(product) === select.dataset.key
          );

          if (item) {
            this.changeCategory(item, select.value);
          }
        });
      });
			
    this.shadowRoot.querySelectorAll("[data-edit]")
      .forEach(button => {
        button.addEventListener("click", () => {
          const item = this.items.find(
            product => this.itemId(product) === button.dataset.edit
          );

          if (item) {
            this.renameProduct(item);
          }
        });
      });			

    this.shadowRoot.querySelectorAll("[data-delete]")
      .forEach(button => {
        button.addEventListener("click", () => {
          const item = this.items.find(
            product => this.itemId(product) === button.dataset.delete
          );

          if (item) {
            this.removeProduct(item);
          }
        });
      });

    this.shadowRoot.querySelectorAll("[data-move-category]")
      .forEach(button => {
        button.addEventListener("click", () => {
          this.moveCategory(
            button.dataset.moveCategory,
            Number(button.dataset.direction)
          );
        });
      });

    this.shadowRoot.querySelectorAll("[data-toggle-category]")
      .forEach(button => {
        button.addEventListener("click", () => {
          this.toggleCategory(button.dataset.toggleCategory);
        });
      });
  }
}
/* =========================================================
   REGISTRAZIONE DELLE CARD
   ========================================================= */

if (!customElements.get("grocery-card")) {
  customElements.define("grocery-card", GroceryCard);
}

if (!customElements.get("grocery-catalog-card")) {
  customElements.define(
    "grocery-catalog-card",
    GroceryCatalogCard
  );
}

window.customCards = window.customCards || [];

window.customCards.push({
  type: "grocery-card",
  name: "Grocery HA Card",
  description: "Lista della spesa personalizzata gestita da Home Assistant"
});

window.customCards.push({
  type: "grocery-catalog-card",
  name: "Grocery HA Catalog Card",
  description: "Gestione categorie del catalogo prodotti per Grocery HA Card"
});	